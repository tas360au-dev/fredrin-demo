import { getMeoPresence } from "./cat.js";
import { analyticsRequest, analyticsRetryDelay } from "./analytics-request.js";

const STORAGE = "vladlin-analytics-v1";
const QUEUE = "vladlin-event-queue-v1";
const THRESHOLDS = { about: 2000, contact: 2000, projects: 5000, experience: 5000, skills: 5000 };
const collectEvent = (name, section) => typeof name === "string"
  && (section !== "analytics" || name === "session_start" || name.startsWith("meo_"));
const TIMEOUT = 30 * 60 * 1000;
const SCRIPT_BASE = new URL("../", import.meta.url);
const read = (storage, key, fallback) => {
  try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const write = (storage, key, value) => {
  try { storage.setItem(key, JSON.stringify(value)); } catch { /* In-memory tracking still works. */ }
};
const uuid = () => crypto.randomUUID();
const empty = () => ({ summary: null, events: [], status: "Connecting…", pending: 0 });
const isId = (id) => typeof id === "string"
  && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);

function platform() {
  const ua = navigator.userAgent;
  const tablet = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const device = tablet ? "tablet" : /Mobi|iPhone|iPod/i.test(ua) ? "mobile" : "desktop";
  const browser = /Edg\//.test(ua) ? "edge" : /Firefox\//.test(ua) ? "firefox"
    : /OPR\//.test(ua) ? "other" : /Chrome\//.test(ua) || /CriOS\//.test(ua) ? "chrome"
    : /Safari\//.test(ua) ? "safari" : "other";
  return { device, browser };
}

export function initAnalytics(navigation = null) {
  let identity;
  let section = navigation?.current() ?? "error";
  let documentId = uuid();
  let totals = {};
  let sent = {};
  let lastTick = performance.now();
  let lastInteraction = Date.now();
  let meoTotal = 0;
  let meoSent = 0;
  let meoSnapshot = null;
  let meoTick = performance.now();
  let meoRunning = getMeoPresence().coding;
  const savedQueue = read(sessionStorage, QUEUE, []);
  let queue = (Array.isArray(savedQueue) ? savedQueue : [])
    .filter((entry) => entry?.event?.id && entry?.context?.session
      && collectEvent(entry.event.name, entry.event.section));
  let state = empty();
  let flushing = false;
  let retry = 0;
  const inFlight = new Set();
  let flushTimer;
  const listeners = new Set();
  const seenCards = new Set();
  const cardTimers = new Map();
  const visibleCards = new Set();
  const tabId = read(sessionStorage, "vladlin-tab", null) ?? uuid();
  write(sessionStorage, "vladlin-tab", tabId);
  const lock = (name, callback) => navigator.locks?.request
    ? navigator.locks.request(name, callback) : Promise.resolve().then(callback);
  const notify = () => {
    state.pending = queue.length;
    listeners.forEach((listener) => { try { listener(state); } catch { /* Keep the portfolio independent. */ } });
  };
  const saveQueue = () => write(sessionStorage, QUEUE, queue);
  const context = () => ({ visitor: identity.visitor, session: identity.session.id,
    started_at: identity.session.started, ...platform() });

  function append(name, properties, eventSection, id = uuid()) {
    if (!collectEvent(name, eventSection)) return;
    const event = { id, name, section: eventSection, at: Date.now(), properties };
    const eventContext = context();
    const cumulative = ["engagement_update", "meo_coding_update"].includes(name);
    const index = cumulative ? queue.findIndex((item) => !inFlight.has(item.event.id)
      && item.context.session === eventContext.session && item.context.visitor === eventContext.visitor
      && item.event.name === name && item.event.properties?.document_id === properties.document_id
      && (name !== "engagement_update" || item.event.section === eventSection)) : -1;
    if (index >= 0) {
      const field = name === "engagement_update" ? "active_ms" : "coding_ms";
      if (queue[index].event.properties[field] >= properties[field]) return queue[index].event.id;
      queue[index] = { context: eventContext, event };
    } else queue.push({ context: eventContext, event });
    if (queue.length > 250) {
      // Time snapshots are replaceable; clicks and section entries are not.
      let drop = queue.findIndex((item) => !inFlight.has(item.event.id)
        && ["engagement_update", "meo_coding_update"].includes(item.event.name));
      if (drop < 0) drop = queue.findIndex((item) => !inFlight.has(item.event.id));
      if (drop >= 0) queue.splice(drop, 1);
      state.status = "Queue limit reached; oldest pending events were dropped";
    }
    saveQueue();
    notify();
    schedule(["engagement_update", "meo_coding_update"].includes(name) ? 400 : 100);
    return id;
  }

  async function ensureIdentity() {
    let changed = false;
    await lock(STORAGE, () => {
      const stored = read(localStorage, STORAGE, null);
      const previous = identity?.session.id;
      const visitor = isId(stored?.visitor) ? stored.visitor : identity?.visitor ?? uuid();
      const now = Date.now();
      const session = isId(stored?.session?.id) && Number.isFinite(stored.session.last)
        && Number.isFinite(stored.session.started) && stored.session.started <= now
        && now - stored.session.last < TIMEOUT
        ? stored.session : { id: uuid(), started: now, last: now };
      session.last = now;
      changed = Boolean(previous && previous !== session.id);
      if (changed) {
        // Finish the old document under its original session before resetting counters.
        sample(false);
        sampleMeo();
        Object.entries(totals).forEach(([target, value]) => {
          value = Math.floor(value);
          if (value > (sent[target] ?? 0)) append("engagement_update", { document_id: documentId, active_ms: value }, target);
        });
        if (Math.floor(meoTotal) > meoSent) append("meo_coding_update", { document_id: documentId, coding_ms: Math.floor(meoTotal) }, section);
        documentId = uuid(); totals = {}; sent = {}; seenCards.clear();
        meoTotal = 0; meoSent = 0; meoSnapshot = null; meoTick = performance.now();
        lastTick = performance.now();
        state = empty();
      }
      identity = { visitor, session };
      write(localStorage, STORAGE, identity);
    });
    if (changed) {
      visibleCards.forEach(cancelCard);
      visibleCards.forEach(considerCard);
    }
    return changed;
  }

  let ready = ensureIdentity().then(() => {
    append("session_start", {}, section);
    if (navigation) append("section_view", { previous: "none" }, section);
  }).catch(() => {
    identity = { visitor: uuid(), session: { id: uuid(), started: Date.now(), last: Date.now() } };
    append("session_start", {}, section);
    if (navigation) append("section_view", { previous: "none" }, section);
  });

  function track(name, properties = {}, eventSection = section, id) {
    if (!collectEvent(name, eventSection)) return;
    const stored = read(localStorage, STORAGE, identity);
    if (identity && stored?.session?.id === identity.session.id && Date.now() - stored.session.last < TIMEOUT) {
      identity.session.last = Date.now();
      write(localStorage, STORAGE, identity);
      return append(name, properties, eventSection, id);
    }
    const oldTime = identity && ["engagement_update", "meo_coding_update"].includes(name);
    // These properties contain a cumulative value captured from the old document.
    // Queue them now; never reuse that value after ensureIdentity resets the document.
    if (oldTime) id = append(name, properties, eventSection, id);
    ready = ready.then(ensureIdentity).then((changed) => {
      if (changed) {
        append("session_start", {}, section);
        if (navigation) append("section_view", { previous: "none" }, section);
      }
      if (!oldTime) {
        if (name === "project_view") {
          seenCards.add(properties.project);
          visibleCards.forEach((card) => {
            if (card.dataset.project === properties.project) cancelCard(card);
          });
        }
        return append(name, properties, eventSection, id);
      }
    }).catch(() => { state.status = "Tracking unavailable"; notify(); });
    return id;
  }

  function schedule(delay = 1500) {
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, Math.max(delay, analyticsRetryDelay()));
  }

  function acceptMeoClock(snapshot, session, document) {
    if (!snapshot || session !== identity?.session.id || document !== documentId
      || !["baseline_ms", "session_ms", "own_document_ms"].every((key) =>
        Number.isSafeInteger(snapshot[key]) && snapshot[key] >= 0)) return;
    if (meoSnapshot && (snapshot.baseline_ms !== meoSnapshot.baseline_ms
      || snapshot.session_ms < meoSnapshot.session_ms
      || snapshot.own_document_ms < meoSnapshot.own_document_ms)) return;
    meoSnapshot = snapshot;
  }

  function acceptCurrent(current, session, status, requestDocument) {
    if (!current || session !== identity.session.id
      || (state.summary && current.summary.events < state.summary.events)) return;
    acceptMeoClock(current.meo_clock, session, requestDocument);
    state = { ...current, status, pending: queue.length };
    document.dispatchEvent(new CustomEvent("vladlin:achievements", {
      detail: { session, achievements: state.summary.achievements }
    }));
  }

  async function flush(beacon = false) {
    if (!identity || !queue.length) return;
    if (analyticsRetryDelay()) { if (!beacon) schedule(); return; }
    if (beacon) {
      const group = queue.filter((item) => item.context.session === queue[0].context.session).slice(0, 50);
      const body = JSON.stringify({ ...group[0].context, document: documentId, events: group.map((item) => item.event) });
      if (body.length < 60000) navigator.sendBeacon?.(new URL("api/events.php", SCRIPT_BASE), new Blob([body], { type: "application/json" }));
      return;
    }
    if (flushing) return;
    flushing = true;
    try {
      await lock("vladlin-send-" + tabId, async () => {
        const group = queue.filter((item) => item.context.session === queue[0].context.session).slice(0, 50);
        group.forEach((item) => inFlight.add(item.event.id));
        const document = documentId;
        const { response, result } = await analyticsRequest(new URL("api/events.php", SCRIPT_BASE), {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...group[0].context, document, events: group.map((item) => item.event) }),
          keepalive: true
        });
        if (!response.ok) {
          const bad = response.status === 422 && Number.isInteger(result.invalid_index)
            ? group[result.invalid_index]?.event.id : null;
          const rejectedSession = response.status === 422 && !bad
            || response.status === 429 && result.code === "session_event_limit";
          if (bad || rejectedSession) {
            const session = group[0].context.session;
            queue = queue.filter((item) => bad ? item.event.id !== bad : item.context.session !== session);
            saveQueue();
            if (rejectedSession && identity.session.id === session) {
              const stored = read(localStorage, STORAGE, null);
              if (stored?.session?.id === session) {
                stored.session.last = 0;
                write(localStorage, STORAGE, stored);
              }
            }
            retry = 0;
            state.status = "Rejected events skipped";
            notify();
            return;
          }
          throw new Error(result.error ?? "Sending failed; will retry");
        }
        const accepted = new Set(result.accepted);
        queue = queue.filter((item) => !accepted.has(item.event.id));
        saveQueue();
        acceptCurrent(result.current, group[0].context.session, "Saved to database", document);
        retry = 0;
        notify();
      });
    } catch (error) {
      state.status = navigator.onLine ? error.message : "Offline; events are queued";
      retry = Math.min(retry + 1, 5);
      notify();
    } finally {
      inFlight.clear();
      flushing = false;
      if (queue.length) schedule(retry ? Math.min(30000, 1000 * 2 ** retry) : 100);
    }
  }

  async function refresh() {
    if (!identity) return;
    const session = identity.session.id;
    const document = documentId;
    try {
      const { response, result } = await analyticsRequest(new URL("api/current.php", SCRIPT_BASE), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitor: identity.visitor, session, document })
      });
      if (!response.ok) throw new Error();
      if (session !== identity.session.id) return;
      acceptCurrent(result.current, session, queue.length ? "Events pending" : "Saved to database", document);
    } catch { if (session !== identity.session.id) return; state.status = "Waiting for database connection"; }
    notify();
  }

  function active() {
    return !document.hidden && document.hasFocus() && Date.now() - lastInteraction < 60000;
  }

  function sendTime(target = section) {
    const value = Math.floor(totals[target] ?? 0);
    if (!identity || value <= (sent[target] ?? 0)) return;
    sent[target] = value;
    track("engagement_update", { document_id: documentId, active_ms: value }, target);
  }

  function sample(send = true) {
    const now = performance.now();
    const elapsed = Math.min(1500, now - lastTick);
    lastTick = now;
    if (!identity || !active() || !navigation || section === "analytics") return;
    const before = totals[section] ?? 0;
    totals[section] = before + elapsed;
    if (send && THRESHOLDS[section] && before < THRESHOLDS[section] && totals[section] >= THRESHOLDS[section]) sendTime();
  }

  function sampleMeo() {
    const now = performance.now();
    if (identity && meoRunning) meoTotal += Math.min(1500, Math.max(0, now - meoTick));
    meoTick = now;
    meoRunning = getMeoPresence().coding;
  }

  function sendMeoTime() {
    sampleMeo();
    const value = Math.floor(meoTotal);
    if (!identity || value <= meoSent) return;
    meoSent = value;
    track("meo_coding_update", { document_id: documentId, coding_ms: value });
  }

  document.addEventListener("vladlin:meo-presence", () => { sampleMeo(); if (!meoRunning) sendMeoTime(); });
  setInterval(sampleMeo, 250);
  setInterval(sendMeoTime, 10000);

  async function loadMeo() {
    await ready;
    sendMeoTime();
    await ready;
    void flush();
    const document = documentId;
    const session = identity.session.id;
    const { response, result } = await analyticsRequest(new URL("api/meo.php", SCRIPT_BASE), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitor: identity.visitor, session, document })
    });
    if (!response.ok) throw new Error(result.error ?? "Meo analytics is temporarily unavailable.");
    acceptMeoClock(result.meo_clock, session, document);
    return { ...result, localDocument: document };
  }

  const activity = () => {
    const resumed = Date.now() - lastInteraction >= 60000;
    lastInteraction = Date.now();
    if (resumed) visibleCards.forEach((card) => {
      if (!cardTimers.has(card)) considerCard(card);
    });
  };
  ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"].forEach((name) => {
    document.addEventListener(name, activity, { passive: true, capture: true });
  });
  window.addEventListener("focus", () => { activity(); lastTick = performance.now(); ready.then(refresh); });
  window.addEventListener("blur", () => { sampleMeo(); sendMeoTime(); sample(); sendTime(); visibleCards.forEach(cancelCard); });
  document.addEventListener("visibilitychange", () => {
    sampleMeo(); sendMeoTime(); sample(); sendTime();
    if (document.hidden) { visibleCards.forEach(cancelCard); flush(true); }
    else { activity(); lastTick = performance.now(); visibleCards.forEach(considerCard); }
  });
  window.addEventListener("pagehide", () => { sampleMeo(); sendMeoTime(); sample(); sendTime(); flush(true); });
  window.addEventListener("online", () => schedule(0));
  setInterval(sample, 1000);
  setInterval(() => { sendTime(); if (queue.length) flush(); }, 10000);

  function cancelCard(card) {
    clearTimeout(cardTimers.get(card));
    cardTimers.delete(card);
  }

  function considerCard(card) {
    cancelCard(card);
    if (section !== "projects" || !active() || seenCards.has(card.dataset.project)) return;
    cardTimers.set(card, setTimeout(() => {
      cardTimers.delete(card);
      if (section !== "projects" || !active() || !visibleCards.has(card)) return;
      seenCards.add(card.dataset.project);
      track("project_view", { project: card.dataset.project });
    }, 2000));
  }

  if (navigation) {
    navigation.onChange((next) => {
      if (next === section) return;
      sampleMeo(); sendMeoTime(); sample(); sendTime(section);
      const previous = section;
      section = next;
      track("section_view", { previous }, section);
      visibleCards.forEach(cancelCard);
      if (section === "projects") visibleCards.forEach(considerCard);
    });
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const card = entry.target.closest("[data-project]");
        if (entry.isIntersecting && entry.intersectionRatio >= 0.75) {
          visibleCards.add(card); considerCard(card);
        } else { visibleCards.delete(card); cancelCard(card); }
      });
    }, { threshold: [0, 0.75, 1] });
    document.querySelectorAll("[data-project] > summary").forEach((heading) => observer.observe(heading));
    window.addEventListener("focus", () => visibleCards.forEach(considerCard));
  }

  document.addEventListener("vladlin:track", (event) => {
    try { track(event.detail.name, event.detail.properties ?? {}); } catch { /* Never block the UI. */ }
  });

  function recoverError() {
    const previous = read(sessionStorage, "vladlin-error", null);
    if (previous && navigation) {
      track("error_return", previous, "error");
      try { sessionStorage.removeItem("vladlin-error"); } catch { /* Optional context. */ }
    }
  }
  if (navigation) ready.then(recoverError);
  window.addEventListener("pageshow", (event) => { if (event.persisted) recoverError(); });

  function trackLink(event) {
    if (event.type === "auxclick" ? event.button !== 1 : event.button !== 0) return;
    const link = event.target.closest("a");
    if (!link) return;
    if (link.dataset.contactMethod) {
      track("contact_click", { method: link.dataset.contactMethod, placement: link.dataset.contactPlacement });
    } else if (link.dataset.linkType) {
      const project = link.closest("[data-project]").dataset.project;
      track("project_link_click", { project, link_type: link.dataset.linkType });
      if (link.dataset.linkType === "unavailable") {
        write(sessionStorage, "vladlin-navigation", { at: Date.now(), project, section });
      }
    } else if (link.classList.contains("about-award")) {
      track("recognition_click", { recognition: "orpetron" });
    } else if (link.classList.contains("back-home-link") && !navigation) {
      const previous = read(sessionStorage, "vladlin-error", null);
      if (previous) {
        track("error_return", previous, "error");
        try { sessionStorage.removeItem("vladlin-error"); } catch { /* Optional context. */ }
      }
    }
  }
  document.addEventListener("click", trackLink, true);
  document.addEventListener("auxclick", trackLink, true);

  if (!navigation) {
    ready.then(() => {
      const previous = read(sessionStorage, "vladlin-navigation", null);
      const known = previous && Date.now() - previous.at < 15000;
      const page = document.body.dataset.errorPage;
      if (!["404", "urban_unavailable"].includes(page)) return;
      const properties = { page, from_section: known ? previous.section : "unknown",
        from_project: known ? previous.project : "none", entry: known ? "internal_link" : "direct_or_unknown" };
      track("page_error", properties, "error");
      write(sessionStorage, "vladlin-error", properties);
      try { sessionStorage.removeItem("vladlin-navigation"); } catch { /* Optional context. */ }
    });
  }
  return {
    subscribe(listener) { listeners.add(listener); listener(state); return () => listeners.delete(listener); },
    refresh: async () => { await ready; sendTime(); await ready; await flush(); return refresh(); },
    flush: async () => { await ready; sendTime(); await ready; return flush(); },
    loadMeo,
    meoClock: () => {
      const total = Math.floor(meoTotal + (identity && meoRunning && getMeoPresence().coding
        ? Math.min(1000, performance.now() - meoTick) : 0));
      return { document: documentId, coding: getMeoPresence().coding, reason: getMeoPresence().reason, total,
        displayTotal: meoSnapshot ? meoSnapshot.baseline_ms + meoSnapshot.session_ms
          + Math.max(0, total - meoSnapshot.own_document_ms) : null };
    },
    getSnapshot: () => state
  };
}
