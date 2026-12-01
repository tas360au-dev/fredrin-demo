import { analyticsRequest } from "./analytics-request.js";
import { renderMetricsGuide } from "./analytics-metrics-guide.js";
import { initAnalyticsAccordions } from "./analytics-accordions.js";
import { sections, projects, achievements, eventRules, eventLabels, label, meoIcon } from "./analytics-definitions.js";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const number = (value) => Number(value ?? 0).toLocaleString("en");
const unit = (value, singular, plural = singular + "s") => Number(value) === 1 ? singular : plural;
const quantity = (value, singular, plural) => number(value) + " " + unit(value, singular, plural);
const rate = (value, total) => total ? (100 * value / total).toFixed(1) + "%" : "—";
const duration = (ms) => {
  const seconds = Math.floor((ms ?? 0) / 1000);
  return seconds >= 60 ? Math.floor(seconds / 60) + "m " + seconds % 60 + "s" : seconds + "s";
};
const date = (iso) => new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));
const time = (iso) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" }).format(new Date(iso));
const empty = (message) => '<p class="analytics-empty">' + esc(message) + '</p>';
const table = (headers, rows) => rows.length ? '<div class="analytics-table-wrap"><table class="analytics-table"><thead><tr>' +
  headers.map((header) => "<th>" + esc(header) + "</th>").join("") + "</tr></thead><tbody>" +
  rows.map((row) => "<tr>" + row.map((cell) => "<td>" + cell + "</td>").join("") + "</tr>").join("") +
  "</tbody></table></div>" : empty("No matching activity yet.");
const breakdown = (values, title = "Action") => table([title, "Count"], Object.entries(values).map(([key, count]) => [esc(label(key)), number(count)]));
const eventDetail = (event) => Object.entries(event.properties).map(([key, value]) =>
  key.replaceAll("_", " ") + ": " + (typeof value === "string" ? label(value) : value)).join(" · ");
const timeline = (events) => events.length ? '<ol class="analytics-timeline">' + events.map((event) =>
  '<li><time>' + esc(time(event.at)) + '</time>' + esc(eventLabels[event.name] ?? event.name) +
  '<small>' + esc(label(event.section)) + (eventDetail(event) ? " · " + esc(eventDetail(event)) : "") + "</small></li>").join("") + "</ol>" : empty("No accepted events yet.");

export function initAnalyticsDashboard(navigation, tracker) {
  const root = document.getElementById("analytics");
  if (!root) return;
  const accordions = initAnalyticsAccordions(root);
  const find = (selector) => root.querySelector(selector);
  const setLoadStatus = (message) => {
    const status = find("[data-load-status]");
    status.textContent = message;
    status.title = message;
  };
  const put = (name, html) => { const target = find('[data-analytics="' + name + '"]'); if (target) { target.innerHTML = html; accordions.refresh(); } };
  let days = 7;
  let version = 0;
  let loaded = false;
  let detailGeneration = 0;
  const requests = {};
  const startRequest = (channel) => ({ channel, ticket: requests[channel] = (requests[channel] ?? 0) + 1, generation: detailGeneration });
  const currentRequest = ({ channel, ticket, generation }) => requests[channel] === ticket && generation === detailGeneration;
  let eventCursor = null;
  let sessionCursor = null;
  let sessionItems = [];
  let eventItems = [];
  let insightIndex = 0;
  const openSessions = {};
  const base = new URL("../api/", import.meta.url);

  async function request(file, params = {}) {
    const url = new URL(file, base);
    url.search = new URLSearchParams({ days, ...params });
    const { response, result } = await analyticsRequest(url, { cache: "no-store" });
    if (!response.ok) throw new Error(result.error ?? "Unable to load analytics.");
    return result;
  }

  const icons = {
    check: '<path d="m5 12 4 4L19 6"/>',
    section: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 9h16m-10 0v11"/>'
  };
  const icon = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>';

  const achievementIcons = {
    found_404: '<path d="M13 3H5v18h14V9l-6-6Zm0 0v6h6M12 12v3m0 3h.01"/>',
    light_mode: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
    custom_theme: '<path d="M12 3a9 9 0 1 0 0 18h2a3 3 0 0 0 2-5 2 2 0 0 1 1-3h1a4 4 0 0 0 4-4c0-4-5-6-10-6Z"/><circle cx="8" cy="8" r=".7"/><circle cx="13" cy="6.5" r=".7"/><circle cx="17" cy="9" r=".7"/><circle cx="6" cy="13" r=".7"/>',
    meo_finale: meoIcon
  };
  const achievementIcon = (name) => '<svg class="about-fact-icon" viewBox="0 0 24 24" aria-hidden="true">' + achievementIcons[name] + '</svg>';
  const achievementConditions = Object.fromEntries(Object.entries(achievements).map(([name, [, rule]]) => [name, rule]));
  const achievementColours = { found_404: "blue", light_mode: "amber", custom_theme: "pink", meo_finale: "green" };

  function showCurrent(state) {
    if (!state.summary) {
      put("current", '<div class="analytics-current-waiting">' + icon("section") +
        '<div><strong>Your story starts here</strong><p>Explore a section or say hello to Meo. Your session will appear once the first events are saved.</p></div></div>');
      return;
    }
    const s = state.summary;
    const thresholds = { about: 2000, projects: 5000, experience: 5000, skills: 5000, contact: 2000 };
    const colours = { about: "blue", projects: "amber", experience: "pink", skills: "purple", contact: "green" };
    const completed = Object.entries(thresholds).filter(([name, threshold]) => (s.active[name] ?? 0) >= threshold).length;
    const opened = Object.keys(s.project_clicks).length;
    const contacts = Object.values(s.contacts).reduce((a, b) => a + b, 0);
    const unlocked = s.achievements.filter((name) => Object.hasOwn(achievements, name));
    const badgeColours = achievementColours;
    const recent = state.events.filter((event) => !["engagement_update", "meo_coding_update"].includes(event.name)).slice(0, 5);
    const feed = recent.length ? timeline(recent) : empty("Your next action will appear here.");
    put("current", '<div class="analytics-session-grid"><div class="analytics-session-main">' +
      '<div class="analytics-session-meta"><span>' + esc(label(state.device)) +
      '</span><span>' + esc(label(state.browser)) + '</span><span>Started ' + esc(time(state.started_at)) + ' UTC</span></div>' +
      '<div class="analytics-exploration-heading"><div><strong>' + completed + '<span> / 5</span></strong><p>' + unit(completed, 'section') + ' explored</p></div>' +
      '</div>' +
      '<div class="analytics-section-progress">' + Object.entries(thresholds).map(([name, threshold]) => {
        const progress = Math.min(100, 100 * (s.active[name] ?? 0) / threshold);
        const complete = progress >= 100;
        return '<button type="button" class="analytics-section-step ' + (complete ? 'is-complete' : '') +
          '" data-navigate="' + name + '" data-color="' + colours[name] + '" style="--step-progress:' + progress + '%" title="' +
          esc(label(name)) + ': ' + duration(s.active[name]) + ' of ' + threshold / 1000 + ' active seconds">' +
          '<span>' + esc(label(name)) + (complete ? icon("check") : "") + '</span><small>' +
          duration(s.active[name]) + ' / ' + threshold / 1000 + 's</small><i aria-hidden="true"></i></button>';
      }).join("") + '</div><div class="analytics-session-stats">' +
      [[unit(s.events, "Event"), s.events], [unit(opened, "Project opened", "Projects opened"), opened],
        [unit(contacts, "Contact click"), contacts], [unit(s.meo, "Meo interaction"), s.meo]].map(([name, value]) =>
        '<div><strong>' + number(value) + '</strong><span>' + name + '</span></div>').join("") +
      '</div><div class="analytics-achievement-heading"><h3>Achievements</h3><span>' + unlocked.length + ' / ' + Object.keys(achievements).length + ' unlocked</span></div>' +
      '<div class="analytics-achievements">' + Object.entries(achievements).map(([name, [title, rule]]) => {
        const unlocked = s.achievements.includes(name);
        return '<span title="' + esc(rule) + '" class="analytics-achievement ' + (unlocked ? "is-complete" : "") +
          '" data-color="' + badgeColours[name] + '">' + achievementIcon(name) +
          esc(title) + '</span>';
      }).join("") + '</div></div><div class="analytics-session-feed"><div class="analytics-feed-heading"><h3>Activity feed</h3>' +
      '</div>' + feed +
      '</div></div>');
  }
  tracker.subscribe(showCurrent);

  function updateMeoClock() {
    if (document.hidden || navigation.current() !== "analytics") return;
    const clock = tracker.meoClock();
    if (clock.displayTotal === null) {
      find("[data-meo-clock-main]").textContent = "—";
      find("[data-meo-clock-fraction]").textContent = "";
      return;
    }
    const total = Math.max(0, Math.floor(clock.displayTotal));
    const hours = Math.floor(total / 3600000);
    const minutes = Math.floor(total / 60000) % 60;
    const seconds = Math.floor(total / 1000) % 60;
    find("[data-meo-clock-main]").textContent = String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0") +
      ":" + String(seconds).padStart(2, "0");
    find("[data-meo-clock-fraction]").textContent = "." + String(total % 1000).padStart(3, "0");
  }

  function showMeo(data) {
    find("[data-meo-pets]").textContent = number(data.pets);
    find("[data-meo-admirers]").textContent = number(data.admirers);
    find("[data-meo-distractions]").textContent = data.distractions_per_minute === null ? "—" : data.distractions_per_minute.toFixed(1);
    find("[data-meo-conversion]").textContent = number(data.conversion_sessions) + "/" + number(data.sessions);
    const insight = find("[data-meo-insight]");
    const hasInsight = data.pets > 0 && data.coding_ms >= 1000;
    insight.style.visibility = hasInsight ? "visible" : "hidden";
    insight.setAttribute("aria-hidden", String(!hasInsight));
    if (hasInsight) {
      const minutes = data.coding_ms / 60000;
      const work = minutes >= 1 ? minutes.toFixed(1) + " minutes" : Math.floor(data.coding_ms / 1000) + " seconds";
      insight.textContent = quantity(data.pets, "bug") + " introduced in " + work + " of\u00a0coding.";
    }
    updateMeoClock();
  }
  setInterval(updateMeoClock, 100);
  document.addEventListener("vladlin:meo-presence", updateMeoClock);

  function updateInsightControls() {
    const track = find('[data-analytics="insights"]');
    const count = track.querySelectorAll(".analytics-insight").length;
    insightIndex = Math.min(Math.max(0, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))), Math.max(0, count - 1));
    find("[data-insight-controls]").hidden = count <= 1;
    find("[data-insight-position]").textContent = count ? (insightIndex + 1) + " / " + count : "";
    find('[data-insight-step="-1"]').disabled = insightIndex === 0;
    find('[data-insight-step="1"]').disabled = insightIndex >= count - 1;
  }

  function showInsights(insights, sessions) {
    insightIndex = Math.min(insightIndex, Math.max(0, insights.length - 1));
    put("insights", insights.length ? insights.map((insight, index) =>
      '<article class="analytics-insight" role="group" aria-roledescription="slide" aria-label="' + (index + 1) + ' of ' + insights.length + '">' +
      '<h3>' + esc(insight.title) + "</h3><p>" + esc(insight.description) +
      '</p>' + (insight.kind === "fact" ? "" : '<p class="analytics-insight-sample">Sample: ' + number(insight.sample) + "</p>") +
      (insight.action ? '<p class="analytics-action">' + esc(insight.action) + "</p>" : "") +
      '<button class="analytics-text-button" type="button" data-open-target="' + esc(insight.target) + '">Inspect the data</button></article>').join("") :
      empty(sessions ? "Not enough data for a comparison yet." : "No visits yet."));
    const track = find('[data-analytics="insights"]');
    track.scrollLeft = insightIndex * track.clientWidth;
    updateInsightControls();
  }

  function moveInsight(step) {
    const track = find('[data-analytics="insights"]');
    const count = track.querySelectorAll(".analytics-insight").length;
    const next = Math.min(Math.max(0, insightIndex + step), count - 1);
    track.scrollTo({ left: next * track.clientWidth,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }
  find('[data-analytics="insights"]').addEventListener("scroll", updateInsightControls, { passive: true });
  find('[data-analytics="insights"]').addEventListener("keydown", (event) => {
    if (event.target !== event.currentTarget || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    moveInsight(event.key === "ArrowRight" ? 1 : -1);
  });

  function showReport(data) {
    const o = data.overview;
    put("metrics", [
      [unit(o.visitors, "Visitor"), number(o.visitors), quantity(o.returning_visitors, "returning visitor"), "sessions"],
      [unit(o.sessions, "Session"), number(o.sessions), duration(o.average_active_ms) + " average active time", "sessions"],
      ["Opened a project", number(o.project_sessions), rate(o.project_sessions, o.sessions) + " of " + quantity(o.sessions, "session"), "projects"],
      ["Selected a contact", number(o.contact_sessions), rate(o.contact_sessions, o.sessions) + " of " + quantity(o.sessions, "session"), "contacts"]
    ].map(([title, value, description, target]) =>
      '<button class="analytics-metric" type="button" data-open-target="' + target + '">' +
      '<span class="analytics-metric-label">' + title + '</span><strong>' + value +
      '</strong><small>' + description + '</small></button>').join(""));
    find("[data-updated]").textContent = "Updated " + time(data.updated_at) + " UTC";
    showInsights(data.insights, o.sessions);
    let dates = Object.keys(data.days);
    if (days) {
      dates = Array.from({ length: days }, (_, index) => {
        const day = new Date(); day.setUTCDate(day.getUTCDate() - days + 1 + index);
        return day.toISOString().slice(0, 10);
      });
    }
    if (dates.length > 30) dates = dates.slice(-30);
    const max = Math.max(1, ...dates.map((day) => data.days[day] ?? 0));
    put("trend", dates.length ? '<div class="analytics-trend" role="img" aria-label="Sessions by UTC day">' + dates.map((day, index) =>
      '<div class="analytics-day" title="' + esc(day) + ': ' + quantity(data.days[day] ?? 0, "session") + '"><b>' + number(data.days[day] ?? 0) +
      '</b><i style="height:' + Math.max(2, 65 * (data.days[day] ?? 0) / max) + 'px"></i><span>' +
      (dates.length <= 7 || index % 5 === 0 || index === dates.length - 1 ? day.slice(5) : "·") + "</span></div>").join("") + "</div>" : empty("No visits recorded yet."));
    const sectionRows = Object.entries(data.sections).map(([name, stats]) => [esc(label(name)), number(stats.sessions),
      number(stats.views), duration(stats.active_ms), duration(stats.sessions ? stats.active_ms / stats.sessions : 0)]);
    put("sections", table(["Section", "Sessions", "Views", "Active time", "Per viewing session"], sectionRows) +
      breakdown(data.exits, "Last portfolio section in inactive sessions"));
    put("projects", table(["Project", "Sessions with card seen", "Sessions opening links", "Total link clicks"],
      Object.entries(data.projects).map(([name, stats]) => [esc(label(name)) +
        (["urban-cms", "enlang", "your-next-project"].includes(name) ? '<small>' + (name === "urban-cms" ? "Unavailable page; excluded from project conversions" : "No external links") + "</small>" : ""),
        number(stats.visible_sessions),
        ["enlang", "your-next-project"].includes(name) ? "—" : number(stats.open_sessions),
        ["enlang", "your-next-project"].includes(name) ? "—" : number(stats.clicks)])) +
      breakdown(data.link_types, "Opened material"));
    const contactSummary = o.contact_sessions
      ? number(o.contact_sessions) + (o.contact_sessions === 1 ? " session clicked a contact link. " : " sessions clicked a contact link. ") +
        number(o.after_project_contact) + " of those sessions opened a project link before choosing a contact. "
      : "No contact links clicked in this period. ";
    put("contacts", '<div class="analytics-split"><div>' +
      table(["Contact method", "Clicks"], ["email", "linkedin", "whatsapp"].map((method) => [esc(label(method)), number(data.contacts[method])])) +
      "</div><div>" + table(["Link location", "Clicks"],
        [["contact", "Contact section"], ["sidebar", "Sidebar"], ["profile", "Profile menu"]]
          .map(([location, title]) => [title, number(data.placements[location])])) +
      '</div></div><p class="analytics-help">' + contactSummary + "These counts track clicks, not messages sent.</p>");
    put("interactive", '<div class="analytics-achievement-cards">' +
      Object.entries(achievements).map(([name, [title, rule]]) => '<article class="analytics-achievement-card" data-color="' +
        achievementColours[name] + '" title="' + esc(rule) + '"><div class="analytics-achievement-title"><span class="analytics-achievement-art">' + achievementIcon(name) +
        '</span><div class="analytics-achievement-copy"><h3>' + esc(title) + '</h3><p class="analytics-achievement-condition">' +
        esc(achievementConditions[name]) + '</p></div></div><div class="analytics-achievement-value"><strong>' +
        number(data.achievements[name]) + '</strong><span>' + unit(data.achievements[name] ?? 0, "session") + '</span></div><span class="analytics-achievement-rate">' +
        rate(data.achievements[name] ?? 0, o.sessions) + ' of ' + quantity(o.sessions, "session") + '</span><progress class="analytics-achievement-progress" max="100" value="' +
        (o.sessions ? Math.min(100, Math.max(0, 100 * (data.achievements[name] ?? 0) / o.sessions)) : 0) +
        '" aria-label="' + esc(title) + ': share of sessions"></progress></article>').join("") + '</div>');
    put("interactive-details", '<div class="analytics-split"><div>' + table(["Theme & sidebar", "Actions"], [
      ["Theme editor opened", number(data.interactive.theme_opens)],
      ["Base theme changes", number(data.interactive.theme_changes)],
      ["Custom themes saved", number(data.interactive.theme_saves)],
      ["Editor closed without saving", number(data.interactive.theme_cancels)],
      ["Sidebar changes", number(data.interactive.sidebar_actions)]
    ]) + "</div><div>" + breakdown(data.experience, "Experience roles expanded") + "</div></div>");
    const platforms = (values, title) => table([title, "Sessions", "Project opens", "Contact selections"],
      Object.entries(values).map(([name, stats]) => [esc(label(name)), number(stats.sessions),
        number(stats.project_sessions) + " · " + rate(stats.project_sessions, stats.sessions),
        number(stats.contact_sessions) + " · " + rate(stats.contact_sessions, stats.sessions)]));
    put("devices", '<div class="analytics-split"><div>' + platforms(data.devices, "Device") + "</div><div>" +
      platforms(data.browsers, "Browser") + '</div></div>');
    put("error-counts", table(["Page shown", "Views", "Recorded returns"], ["404", "urban_unavailable"].map((name) =>
      [esc(label(name)), number(data.errors[name]), number(data.error_returns[name])]))) ;
    const summaries = {
      sections: quantity(Object.values(data.sections).reduce((sum, value) => sum + value.views, 0), "section view"),
      projects: quantity(o.project_sessions, "session") + " opened work",
      contacts: quantity(o.contact_sessions, "session") + " selected a contact",
      devices: quantity(Object.keys(data.devices).length, "device category", "device categories"),
      sessions: quantity(o.visitors, "visitor") + " · " + quantity(o.sessions, "session"),
      errors: quantity(Object.values(data.errors).reduce((sum, value) => sum + value, 0), "page view"),
      events: quantity(o.events, "saved event")
    };
    Object.entries(summaries).forEach(([key, value]) => {
      find('[data-summary="' + key + '"]').textContent = value;
    });
  }

  async function loadSession(id, target = "session-detail", quiet = false) {
    openSessions[target] = id;
    const token = startRequest(target);
    if (!quiet) put(target, empty("Loading session…"));
    try {
      const result = await request("sessions.php", { session: id });
      if (!currentRequest(token)) return;
      const s = result.session;
      put(target, '<h3>' + esc(s.visitor) + " · " + esc(date(s.started_at)) + ' UTC</h3><p class="analytics-help">' +
        esc(label(s.device)) + " · " + esc(label(s.browser)) + " · " + (s.returning ? "Returning visitor" : "First visit") +
        (s.visitor_sessions ? " · " + quantity(s.visitor_sessions, "visit") + " total" : "") + "</p>" +
        (result.truncated ? '<p class="analytics-help">Showing the latest 300 events in this session.</p>' : "") + timeline(result.events));
    } catch (error) { if (currentRequest(token)) put(target, '<p class="analytics-error">' + esc(error.message) + "</p>"); }
  }

  function sessionRows(sessions) {
    return sessions.map((s) => [esc(s.visitor) + '<small>' + (s.returning ? "Returning" : "New") +
      (s.visitor_sessions ? " · " + quantity(s.visitor_sessions, "visit") + " total" : "") + "</small>",
      esc(date(s.started_at)) + '<small>UTC · ' + esc(label(s.device)) + " / " + esc(label(s.browser)) + "</small>",
      number(s.summary.events), quantity(Object.keys(s.summary.project_clicks).length, "project") + " · " + quantity(Object.values(s.summary.contacts).reduce((a, b) => a + b, 0), "contact click"),
      '<button class="analytics-text-button" type="button" data-session="' + s.id + '">View timeline</button>']);
  }

  const mergeRows = (fresh, existing) => {
    const rows = new Map(existing.map((item) => [item.id, item]));
    fresh.forEach((item) => rows.set(item.id, item));
    return [...rows.values()].sort((a, b) => b.id - a.id);
  };
  const inPeriod = (iso) => {
    if (!days) return true;
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    day.setUTCDate(day.getUTCDate() - days + 1);
    return new Date(iso) >= day;
  };

  async function loadSessions(append = false, preserve = false) {
    const button = find("[data-more-sessions]");
    if (append && (!sessionCursor || button.disabled)) return;
    const token = startRequest("sessions");
    button.disabled = true;
    if (!append && !preserve) { sessionCursor = null; sessionItems = []; button.hidden = true; }
    try {
      const result = await request("sessions.php", append ? { before: sessionCursor } : {});
      if (!currentRequest(token)) return;
      if (!preserve || !sessionItems.length || !result.sessions.some((fresh) =>
        sessionItems.some((old) => old.id === fresh.id))) sessionCursor = result.next;
      sessionItems = mergeRows(result.sessions, append || preserve ? sessionItems : [])
        .filter((item) => inPeriod(item.last_seen));
      put("sessions", table(["Anonymous visitor", "Session started", "Events", "Actions", ""], sessionRows(sessionItems)));
      button.hidden = !sessionCursor;
      accordions.refresh();
    } catch (error) {
      if (currentRequest(token)) put("sessions", empty(error.message));
    } finally { if (currentRequest(token)) button.disabled = false; }
  }

  function eventRows(events, expanded = new Set()) {
    return events.map((event) => '<details class="analytics-event" data-event-id="' + event.id + '"' +
      (expanded.has(String(event.id)) ? ' open' : '') + '><summary><time>' + esc(date(event.at)) + ' UTC</time>' +
      esc(eventLabels[event.name] ?? event.name) + " · " + esc(label(event.section)) +
      '</summary><pre>' + esc(JSON.stringify(event.properties, null, 2)) + '</pre><button class="analytics-text-button" type="button" data-session="' +
      event.session + '">View session timeline</button></details>').join("");
  }

  async function loadEvents(append = false, preserve = false) {
    const button = find("[data-more-events]");
    if (append && (!eventCursor || button.disabled)) return;
    const token = startRequest("events");
    button.disabled = true;
    if (!append && !preserve) { eventCursor = null; eventItems = []; button.hidden = true; }
    try {
      const result = await request("events.php", { limit: 10, event: find("[data-event-filter]").value,
        ...(append ? { before: eventCursor } : {}) });
      if (!currentRequest(token)) return;
      if (!preserve || !eventItems.length || !result.events.some((fresh) =>
        eventItems.some((old) => old.id === fresh.id))) eventCursor = result.next;
      const expanded = new Set([...find('[data-analytics="events"]').querySelectorAll("details[open]")]
        .map((item) => item.dataset.eventId));
      eventItems = mergeRows(result.events, append || preserve ? eventItems : [])
        .filter((item) => inPeriod(item.at));
      put("events", eventItems.length ? eventRows(eventItems, expanded) : empty("No events match this filter."));
      accordions.refresh();
      button.hidden = !eventCursor;
    } catch (error) {
      if (currentRequest(token)) put("events", empty(error.message));
    } finally { if (currentRequest(token)) button.disabled = false; }
  }

  async function loadErrors() {
    const token = startRequest("errors");
    try {
      const result = await request("events.php", { event: "page_error" });
      if (!currentRequest(token)) return;
      put("error-history", table(["Time (UTC)", "Page", "Known entry", ""], result.events.slice(0, 20).map((event) =>
        [esc(date(event.at)), esc(label(event.properties.page)), event.properties.entry === "internal_link"
          ? esc(label(event.properties.from_section)) + " → " + esc(label(event.properties.from_project))
          : "Direct / previous path unknown",
        '<button class="analytics-text-button" type="button" data-error-session="' + event.session + '">Inspect path</button>'])));
    } catch (error) {
      if (currentRequest(token)) put("error-history", empty(error.message));
    }
  }

  async function load(full = true) {
    const requestVersion = ++version;
    if (full) {
      detailGeneration++;
      eventCursor = null; sessionCursor = null;
      find("[data-more-events]").disabled = true;
      find("[data-more-sessions]").disabled = true;
    }
    const button = find("[data-refresh]");
    button.disabled = true;
    setLoadStatus("Refreshing…");
    try {
      // Read independently: a stalled event upload must not block the report.
      void tracker.flush().catch(() => {});
      const [report, meo] = await Promise.allSettled([
        request("analytics.php").then((data) => {
          if (requestVersion === version) { showReport(data); loaded = true; }
          return data;
        }),
        tracker.loadMeo().then((data) => {
          if (requestVersion === version) showMeo(data);
          return data;
        })
      ]);
      if (requestVersion !== version) return;
      const errors = [];
      if (meo.status === "rejected") errors.push(meo.reason.message);
      if (report.status === "rejected") {
        errors.push(report.reason.message + (loaded ? " Previous figures are retained." : ""));
      }
      // Keep loaded pages and open timelines, but refresh a disclosure when opened.
      const opened = (name) => find('[data-detail="' + name + '"]')?.open;
      const tasks = [];
      if (full || opened("sessions")) tasks.push(loadSessions(false, !full));
      if (full || opened("events")) tasks.push(loadEvents(false, !full));
      if (full || opened("errors")) tasks.push(loadErrors());
      for (const [target, id] of Object.entries(openSessions)) {
        if (id && (full || opened(target === "error-detail" ? "errors" : "sessions")))
          tasks.push(loadSession(id, target, true));
      }
      await Promise.all(tasks);
      if (requestVersion === version) setLoadStatus(errors.join(" "));
    } catch (error) {
      if (requestVersion === version) setLoadStatus(error.message + (loaded ? " Previous figures are retained." : ""));
    } finally { if (requestVersion === version) button.disabled = false; }
  }

  root.addEventListener("click", (event) => {
    const step = event.target.closest("[data-insight-step]");
    if (step) moveInsight(Number(step.dataset.insightStep));
    const navigate = event.target.closest("[data-navigate]");
    if (navigate) navigation.navigate(navigate.dataset.navigate);
    const open = event.target.closest("[data-open-target]");
    if (open) {
      const detail = find('[data-detail="' + open.dataset.openTarget + '"]');
      if (detail) {
        accordions.open(detail);
        detail.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
      }
    }
    const session = event.target.closest("[data-session]");
    if (session) {
      const detail = find('[data-detail="sessions"]');
      accordions.open(detail);
      loadSession(session.dataset.session);
    }
    const errorSession = event.target.closest("[data-error-session]");
    if (errorSession) loadSession(errorSession.dataset.errorSession, "error-detail");
  });
  root.addEventListener("toggle", (event) => {
    const detail = event.target;
    if (!detail.open || !detail.matches(".analytics-details")) return;
    if (detail.dataset.detail === "sessions") loadSessions();
    if (detail.dataset.detail === "events") loadEvents();
    if (detail.dataset.detail === "errors") loadErrors();
  }, true);
  find("[data-refresh]").addEventListener("click", () => { tracker.refresh(); load(); });
  find("[data-period]").addEventListener("change", (event) => {
    Object.keys(openSessions).forEach((key) => delete openSessions[key]);
    days = Number(event.target.value);
    insightIndex = 0;
    put("session-detail", ""); put("error-detail", "");
    load();
  });
  find("[data-event-filter]").innerHTML = '<option value="">All events</option>' + eventRules.map(([name, title]) =>
    '<option value="' + name + '">' + esc(title) + "</option>").join("");
  find("[data-event-filter]").addEventListener("change", () => loadEvents());
  find("[data-more-events]").addEventListener("click", () => loadEvents(true));
  find("[data-more-sessions]").addEventListener("click", () => loadSessions(true));
  put("rules", renderMetricsGuide());
  navigation.onChange((section) => { if (section === "analytics") load(); });
  if (navigation.current() === "analytics") load();
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && navigation.current() === "analytics") load();
  });
  setInterval(() => {
    if (navigation.current() === "analytics" && !document.hidden && !find("[data-refresh]").disabled) load(false);
  }, 15000);
}
