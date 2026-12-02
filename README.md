# fredrin-demo

Portfolio built with HTML, CSS and native JavaScript modules. PHP renders each public route from one shared HTML source; there is no front-end build step. The analytics environment uses PHP and MySQL.

Run in Ubuntu WSL from the project directory:

    python3 scripts/dev.py setup
    python3 scripts/dev.py start

Open http://localhost:8089/fredrin/. Stop with `python3 scripts/dev.py stop`; the local database is preserved. Do not serve the repository with a plain static server after creating local credentials.

The development tools keep MySQL, its data and credentials under ignored `.dev/`, without changing system packages, Apache, PHP or Docker. See [DEPLOY.md](DEPLOY.md) for status checks and transfer to the existing production server. Analytics records real interactions, sessions and achievements. Apply the database schema with `php scripts/migrate.php`. Meo Analytics shares the About cat through localStorage and measures visible coding time in focused browser tabs.

## Files

- index.html: shared portfolio source: content, navigation, project cards and the cat illustration.
- index.php: public PHP entry point for the portfolio routes.
- app/portfolio.php and app/seo.php: shared route data, HTML rendering, metadata and Schema.org.
- js/seo.js: metadata updates during browser navigation.
- nojs.css: native navigation fallback when JavaScript is unavailable.
- 404.html: generic Page not found page with a Homepage link.
- 403.html: Urban CMS unavailable message with a Back link to Projects; served with HTTP 403 through Apache.
- themes.css: shared palette, semantic color tokens and light-theme overrides.
- styles.css: component styles grouped by section, followed by responsive rules and reduced-motion overrides.
- theme.js: early theme initialization, custom color overrides, persistence and the shared theme API. It loads before styles to apply the saved theme before rendering.
- theme-settings.css: profile settings entry and responsive color-editor dialog.
- js/theme-settings.js: color discovery, live preview, color and opacity editing, save, cancel and reset.
- navigation.js: application entry point that initializes independent UI features.
- js/navigation.js: path navigation, legacy hash compatibility, metadata and keyboard shortcuts.
- js/analytics-metrics-guide.js: metric definitions, collection/privacy pills and the nested event glossary.
- js/sidebar.js: project-group collapse and project navigation.
- js/sidebar-layout.js: early restoration of desktop sidebar width and collapsed state, pointer and keyboard resizing, and Ctrl+\ toggle.
- js/account-panels.js: profile and notification panels.
- js/notifications.js: per-notification and bulk read actions, persisted in fredrin-read-notifications with cross-tab synchronization.
- js/tooltips.js: delayed navigation hints.
- js/cat.js: cat speech rotation, finale animation control and click handling.
- js/experience.js: reversible height animation for Experience accordions, native summary keyboard behavior and responsive size updates.
- js/mobile-layout.js: mobile drawer, focus handling and project accordions.

## Colors and responsive behavior

All color literals belong in themes.css. Components use semantic tokens; light theme changes their values through html[data-theme="light"]. The selected base theme is stored under fredrin-theme in localStorage. Custom overrides for dark and light are stored separately in the versioned fredrin-custom-themes record. The editor discovers color tokens directly from themes.css; edits preview without writing storage until Save theme. Cancel, Escape and closing the dialog restore the last saved state. Reset colors clears the current base theme overrides; Save theme makes the reset permanent.

Storage updates rebase an open draft without discarding local edits. Saving merges locally changed tokens into the latest stored settings; when the same token was edited in both tabs, the local draft takes precedence on Save. Cat illustration colors and technical SVG mask tokens remain fixed and are excluded from color editing and saved overrides.

The settings dialog enters and exits in 150 ms, respecting reduced-motion preferences. Short viewports scroll the whole dialog. Section keyboard shortcuts are suspended while a modal dialog is open.

Experience entries, Skills cards and project tags assign shared palette colors with data-color. The mapping is declared once in styles.css. Skills cards also use stable data-category identifiers, and project tags use data-tag identifiers, so moving cards or editing labels does not change their colors.

About is served at /fredrin/. Other sections use /fredrin/projects/, /fredrin/experience/, /fredrin/skills/, /fredrin/contact/ and /fredrin/analytics/. Legacy #about, #projects, #experience, #skills, #contact and #analytics links continue to work and are replaced in browser history with their canonical path, preserving query parameters.

At widths up to 900px, navigation moves into the drawer and Projects becomes nested vertical accordions. Backlog and its card start expanded; other columns start collapsed. User accordion choices are retained when switching between desktop and mobile layouts. At widths up to 640px, About, Skills and the Experience timeline use a single-column layout. Desktop project cards remain expanded.

On desktop, the sidebar content resizes from 180 to 420px, plus a 20px collapse rail. The resize target is 12.5px wide, with a 2px line on its right edge that appears on hover only. Collapsing and expanding animate sidebar width and workspace position together over 200ms; dragging updates immediately. The default total width is 229px; collapsing leaves only the rail and expanding restores the last width. Width and collapsed state persist in `fredrin-sidebar-layout`. The resize separator supports Left/Right (10px), Shift+Left/Right (50px), Home/End and Escape to cancel a drag. Desktop state does not change the mobile drawer.

Sidebar colors use the existing theme editor: `--surface-hover` (Base colors: Hover backgrounds & resize line) controls the resize highlight; `--surface-button-hover` (Surfaces & borders: Sidebar toggle hover) controls the collapse rail hover, including opacity. Sidebar width variables are layout values and are not offered as colors.

The header theme switch and the editor Light/Dark buttons crossfade the page over 220ms using the shared View Transitions handler when available. Initial theme restoration and individual color edits remain immediate. Editor buttons animate hover backgrounds and text over 120ms. Reduced motion and older browsers switch directly; repeated requests keep the latest selected theme.

Experience accordions animate their content height over 220ms, can reverse mid-animation, and adapt to text reflow. Reduced motion opens and closes immediately. Hover shadows match Projects using the existing shadow palette. On mobile the timeline marker aligns with the vertical center of the role icon.


## Analytics checks

With the local dev environment running:

    php tests/analytics-facts.php
    php tests/analytics-periods.php
    python3 tests/analytics-api.py
    python3 tests/meo-sessions.py
    node tests/analytics-browser.cjs

The API checks create isolated test visitors and remove only their records afterward.
Browser checks mock event ingestion, so they do not add test traffic to the dashboard.
They use an existing Playwright installation; set PLAYWRIGHT_MODULE to its module path
and CHROME_PATH to an existing Chrome executable when needed. ANALYTICS_BASE can
override the default http://localhost:8089/fredrin/.

The What the data says block shows simple facts from the first session: most visited
sections, most opened projects, and Contact views alongside actual contact selections.
Comparisons appear as enough data accumulates; the selected period applies to both.


## Metric definitions in Analytics

How metrics work groups the existing rules into Conversions, Engagement time,
Identity & sessions, Meo analytics, Data reliability, and Interpretation & scope.
The guide uses two columns on desktop and one on mobile. Formulas are highlighted;
the complete Event glossary is a nested disclosure, collapsed by default, with the
same animation and reduced-motion behavior as the other Analytics accordions.

The collection and privacy pills describe the existing tracker. Traffic sources
are not listed because they are not collected. No new data fields or dependencies
were added. The Meo Analytics panel retains its existing behavior.


## Achievements

- Oops Engineer — Find the 404 page. Trigger: the portfolio’s 404 page is shown; Urban CMS is excluded.
- The Bright Knight — Switch to light mode. Trigger: an actual light-mode selection in the header or theme editor; restoring a saved theme does not count.
- Designer of the Year — Save custom colours. Trigger: a successful save with at least one changed colour token; cancelling or saving no changes does not count.
- Final Meow — Reach Meo’s final message. Trigger: the final message is visible with an on-screen cat in a focused browser tab; starting the animation or ten pets alone does not count.

The server awards each achievement once per session. Cards, current-session badges,
notifications and the event glossary use the same names and descriptions.
Full exploration and project opening remain ordinary portfolio analytics.
Migration 002 backfills achievements supported by historical events and refreshes
cached totals without deleting original events. Existing stored Final Meow awards
are retained; an old animation-start event alone is not treated as proof that its
final message was reached.


On mobile (up to 900px), Analytics achievement cards form a single column.
Detail titles and their summaries are vertically centered. The Analytics cat
matches the About artwork at a fixed mobile scale. The single-line speech bubble
anchors to the SVG face geometry and stays within its panel; its tail keeps its
original direction. Final Meow requires at least 90% of the actual message to be
inside the panel and browser viewport, rather than only an on-screen cat body.


## Analytics correctness and delivery

Periods select actions by their occurrence time, including activity from sessions
that began before the selected UTC boundary. Credited time increments crossing
midnight are split at that boundary. Session details keep their complete timeline
so an earlier project click can explain a contact selection inside the period.
The chart shows sessions with activity per UTC day; a session spanning two days
can appear on both days, while the overview counts it once in the selected period.

Migration 003 adds cached, server-bounded time increments. The migration command
rebuilds historical session summaries from retained raw events, one transaction per
session, and can be resumed safely. Client-reported counters remain unchanged for
audit and retry deduplication. Active time and Meo time each share one wall-clock
budget across all documents in a session, plus a one-second initial delivery
allowance. A fresh document ID grants no additional allowance. Duration collected
before the first successful server contact cannot be independently verified and
may be reduced. Replayed events never increase credit.

Pending cumulative snapshots are merged by session/document/section so regular
time updates cannot flood out clicks. The queue remains bounded at 250 entries;
when it is full, replaceable time snapshots are removed before actions. More than
250 distinct pending actions can still exceed browser-side capacity.

API requests and JSON reads have an eight-second deadline. Report reads proceed
independently of uploads. Auto-refresh also refreshes open detail panels and
selected timelines while preserving already loaded event pages and expanded
events. Opening a closed detail panel fetches its current data.

Analytics is display-only. Its section views, engagement time, theme changes,
sidebar/contact actions and other ordinary events are excluded from collection
and reporting; Meo time, pets and the finale remain tracked. A technical
session-start record anchors server timing but an Analytics-only visit with no
Meo activity does not count as a visit. Migration 005 rebuilds old summaries,
retains ordinary raw history and removes only derived theme awards triggered
solely on Analytics. Average active time covers the five portfolio sections.
Visitors & sessions returns 10 rows per cursor page, as Event explorer does.
The Meo definition and Final Meow achievement share one icon source.

## Meo session timer

Migration 006 adds an immutable meo_baseline_ms to each session. The first
accepted batch snapshots the global credited total, excluding that session's
own time. Existing sessions initialize it on their next batch. Reloads and tabs
sharing the session reuse this server-side snapshot.

The visible timer is: baseline + credited session time + unacknowledged local
document time. Every receipt includes both credited session time and the raw
maximum already processed for that document, from the same database snapshot.
Old receipts and responses for a different document/session are ignored.
Other visitors keep increasing the global database total without moving this
session's timer; their time enters the next session's baseline. Other Meo
statistics still use current all-time totals.

Cumulative updates are sent every 10 seconds and when Meo stops, the tab loses
focus/visibility, or the page closes. Replays add nothing. Queued updates survive
reloads; unacknowledged/offline time remains subject to the existing server bound.


## SEO, social previews and AI-readable content

Deploy this version through the usual Git workflow. Existing Apache/PHP and
the application's .htaccess handle the routes immediately after git pull.
There is no build, new dependency, database migration or service restart for
this change. mod_rewrite and AllowOverride must already be enabled as described
in the deployment instructions.

Every section returns its selected content, title, description, canonical URL,
Open Graph, Twitter Card and JSON-LD in the original HTTP response. Browser
navigation updates the same metadata without reloading the document. All
visitors and crawlers receive the same HTML. Native links work without
JavaScript, including on mobile.

The main canonical URL is https://vladis.dev/fredrin/. The old /fredrin/#...
links are preserved with history.replaceState; URL fragments are handled in
the browser because they are never sent to the server. Query parameters are
retained. Direct index.html, index.php and about aliases redirect to the main
URL with HTTP 301. Section URLs without a trailing slash redirect to their
canonical form. The 403 and 404 documents retain their error status and noindex.

Public portfolio pages allow indexing and large image previews. Analytics
uses noindex, follow in both its HTML and HTTP response. API responses use a
noindex header when Apache mod_headers is available.

Structured data connects Person, WebSite and the current WebPage. About uses
ProfilePage, Contact uses ContactPage and Projects uses CollectionPage with
an ItemList of CreativeWork entries. Project names and descriptions are
derived from the HTML cards, excluding the invitation placeholder. Permanent
project anchors are available as /fredrin/projects/#project-tas360, etc.

Five 1200x630 PNG previews live in assets/og/. Their editable HTML source is
scripts/og-preview.html. Regenerate locally with node scripts/render-og.cjs,
using an existing Playwright installation (PLAYWRIGHT_MODULE and CHROME_PATH
are supported). Commit the generated PNGs with source changes; production
does not run the generator.

The sitemap is https://vladis.dev/fredrin/sitemap.xml. It contains the five
indexable portfolio routes, excluding Analytics, aliases and errors.
Submit it in Google Search Console and Bing Webmaster Tools after deployment.

Crawler permissions are controlled by https://vladis.dev/robots.txt at the
domain root, outside this repository. A robots.txt under /fredrin/ would not
control crawlers. If the existing root policy permits /fredrin/, no change is
needed to deploy. For automatic sitemap discovery, an optional addition to
the existing root robots.txt is:

    Sitemap: https://vladis.dev/fredrin/sitemap.xml

This repository does not alter the parent site's crawler or training policy.
llms.txt is an optional plain-text guide to the public portfolio and its
existing case studies. The HTML content remains the primary source.

Run python3 scripts/check-seo.py to verify the real .htaccess rules with an
isolated Apache/PHP process on a temporary loopback port. The check covers
routes, redirects, metadata, JSON-LD, image dimensions, sitemap, crawler
parity, error statuses and private-path denials without touching analytics.

Set SEO_BROWSER=1 to include scripts/check-navigation.cjs in that Apache
check, or run the browser script against an existing development server
with SEO_BASE. Browser checks mock all analytics traffic and cover old
hash links, parameters, reloads, Back/Forward, keyboard shortcuts, mobile,
no-JavaScript navigation and metadata consistency.


The focused Meo clock regression is tracked in scripts/check-meo-clock.cjs.
Run it with node scripts/check-meo-clock.cjs against the local development
server (ANALYTICS_BASE or SEO_BASE can override its URL; PLAYWRIGHT_MODULE
and CHROME_PATH select an existing browser installation). All API traffic
and page-close beacons are mocked. It verifies independent visitors, reloads,
stale receipts and session renewal. Comparisons account for coding time
that continues during requests and for local time not yet acknowledged by
the server.
