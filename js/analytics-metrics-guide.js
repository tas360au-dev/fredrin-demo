import { eventRules, meoIcon } from "./analytics-definitions.js";

const esc = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const paths = {
  conversions: '<path d="M4 5h16l-6 7v6l-4 2v-8L4 5Z"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  identity: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8" cy="11" r="2"/><path d="M5 16c0-3 6-3 6 0m3-6h4m-4 4h4"/>',
  meo: meoIcon,
  reliability: '<path d="m12 3 8 3v5c0 5-8 10-8 10S4 16 4 11V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  scope: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
  track: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  privacy: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>'
};
const icon = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths[name] + '</svg>';
const formula = (title, expression) => '<div class="analytics-metric-formula"><span>' + title + '</span><code>' + expression + '</code></div>';
const note = (title, text) => '<li><strong>' + title + '</strong> ' + text + '</li>';

export function renderMetricsGuide() {
  const tracked = ["Sessions", "Section views", "Project interactions", "Contact clicks",
    "Active time", "Theme changes", "Meo interactions", "Achievements"];
  const excluded = ["IP addresses", "Browser fingerprints", "Typed input", "Full URLs", "Full User-Agent"];
  const coverage = (title, type, items, color) =>
    '<section class="analytics-coverage-group" data-color="' + color + '"><h3>' + icon(type) + title + '</h3>' +
    '<ul class="analytics-coverage-pills">' + items.map((item) => '<li>' + item + '</li>').join("") + '</ul></section>';
  const definitions = [
    ["Conversions", "conversions", "blue",
      '<ul>' +
      note("Projects:", "at least one available project link opened in a session. Urban CMS is excluded.") +
      note("Contacts:", "at least one email, LinkedIn or WhatsApp link clicked. A click does not confirm a message was sent.") +
      '</ul>' +
      formula("Project conversion", "(Sessions opening a project / all sessions) × 100%") +
      formula("Contact conversion", "(Sessions clicking a contact / all sessions) × 100%")],
    ["Engagement time", "time", "amber",
      '<ul>' +
      note("Active time", "pauses when hidden, unfocused or idle for 60 seconds.") +
      note("Viewing sessions:", "sessions with a section view or active reading in the period, including reading continued past midnight.") +
      note("Full exploration:", "About and Contact need 2 active seconds each; Projects, Experience and Skills need 5. Analytics is excluded.") +
      '</ul>' +
      formula("Average active time", "Active time across 5 portfolio sections / all sessions") +
      '<p class="analytics-definition-note">Analytics is display-only: its views, active time and ordinary interactions are excluded. Meo is tracked separately on both tabs.</p>'],
    ["Identity & sessions", "identity", "purple",
      '<ul>' +
      note("Visitor:", "a random anonymous browser key. Clearing storage creates a new visitor.") +
      note("Session:", "shared across reloads and browser tabs; expires after 30 minutes without activity.") +
      note("Selected period:", "counts actions in that UTC period, including sessions that began earlier. Daily bars count sessions with activity that day.") +
      note("Platform:", "device category and browser family, without the full User-Agent.") +
      '</ul>'],
    ["Meo analytics", "meo", "green",
      '<ul>' +
      note("Coding time:", "all-time coding time with at least 25% of the artwork visible in focused tabs, including passive viewing. Pauses off-screen, when hidden or unfocused, and during the finale.") +
      note("Displayed timer:", "the global total fixed at session start plus this session’s coding time. Other visitors contribute to the server total and appear when your next session starts. Reloading keeps the same starting total.") +
      note("Pets:", "actual clicks or keyboard activations. Mirrored storage updates do not count.") +
      note("Unique admirers:", "anonymous visitors who petted Meo.") +
      '</ul>' +
      formula("Pets per coding minute", "Total pets / total coding minutes") +
      formula("Sessions with 10+ pets", "Qualifying sessions / all sessions")],
    ["Data reliability", "reliability", "teal",
      '<ul>' +
      note("Event IDs", "prevent duplicate records when delivery is retried.") +
      note("Cumulative time", "uses the maximum per document; repeated delivery does not add time again.") +
      note("Verified time", "cannot exceed server-observed elapsed time for the session. Time collected before the first server contact may be limited.") +
      note("Achievements", "are derived by the server, once per type in each session.") +
      note("Unavailable pages", "record the 404 or Urban CMS page shown and known entry context; HTTP status codes are not inspected.") +
      '</ul>'],
    ["Interpretation & scope", "scope", "slate",
      '<ul>' +
      note("Comparisons", "need 20 relevant observations per group and a substantial difference. These are demo rules, not statistical significance tests.") +
      note("“Card seen”", "does not mean read; “link opened” does not confirm the destination loaded.") +
      note("Real visits", "power this public demo. Blocked scripts, browser tools and cleared storage can affect collection.") +
      note("UTC", "is used for timestamps and periods. The All time chart shows up to the latest 30 days with activity.") +
      '</ul>']
  ];
  const glossary = '<details class="analytics-glossary"><summary><strong>Event glossary</strong><span>' + eventRules.length +
    ' events</span></summary><div class="analytics-glossary-table-wrap"><table class="analytics-glossary-table">' +
    '<thead><tr><th>Event</th><th>Trigger / meaning</th><th>Integration</th></tr></thead><tbody>' +
    eventRules.map(([name, , rule, files]) => '<tr><td><code class="analytics-code-pill">' + esc(name) + '</code></td>' +
      '<td data-label="Trigger / meaning">' + esc(rule) + '</td><td data-label="Integration"><div class="analytics-integration-files">' +
      files.split(" / ").map((file) => '<code class="analytics-code-pill analytics-code-reference">' + esc(file) + '</code>').join("") +
      '</div></td></tr>').join("") + '</tbody></table></div></details>';
  return '<div class="analytics-metrics-guide"><div class="analytics-coverage">' +
    coverage("What we track", "track", tracked, "blue") +
    coverage("What we don’t store", "privacy", excluded, "green") +
    '</div><div class="analytics-definition-grid">' +
    definitions.map(([title, type, color, body]) => '<section class="analytics-metric-definition" data-color="' + color + '">' +
      '<h3>' + icon(type) + title + '</h3>' + body + '</section>').join("") +
    '</div>' + glossary + '</div>';
}
