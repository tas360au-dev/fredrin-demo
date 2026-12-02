// Existing Playwright only. All analytics requests/beacons are mocked.
const assert = require("node:assert/strict");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.SEO_BASE || "http://localhost:8089/fredrin/";
const sections = ["about", "projects", "experience", "skills", "contact", "analytics"];
const pathFor = id => new URL(id === "about" ? "" : id + "/", BASE).pathname;
async function assertAnalyticsLoaded(page) {
  await page.waitForFunction(() => !document.querySelector("[data-refresh]").disabled);
  assert.equal(await page.locator("[data-load-status]").textContent(), "", "Analytics must finish loading without handled errors");
  assert.deepEqual(await page.locator('[data-analytics="metrics"] .analytics-metric strong').allTextContents(),
    ["7", "9", "3", "2"], "Report figures must come from the mocked report");
  assert.match(await page.locator("[data-updated]").textContent(), /^Updated /);
  await page.waitForFunction(() => /^\d{2}:\d{2}:\d{2}$/.test(document.querySelector("[data-meo-clock-main]").textContent));
  assert.equal(await page.locator("[data-meo-pets]").textContent(), "3");
  assert.equal(await page.locator("[data-meo-admirers]").textContent(), "1");
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    headless: true, args: ["--no-sandbox"]
  });
  try {
    const context = await browser.newContext();
    await context.addInitScript(() => { navigator.sendBeacon = () => true; });
    const unexpectedApi = [];
    const report = {
      period: 7, timezone: "UTC", updated_at: new Date().toISOString(),
      overview: {
        visitors: 7, sessions: 9, returning_visitors: 2, events: 40,
        project_sessions: 3, contact_sessions: 2, active_ms: 140000,
        average_active_ms: 15556, after_project_contact: 1
      },
      days: {[new Date().toISOString().slice(0, 10)]: 9},
      sections: Object.fromEntries(sections.filter(id => id !== "analytics").map(id => [
        id, {
          sessions: {about: 9, projects: 3, contact: 2}[id] || 0,
          views: {about: 9, projects: 3, contact: 2}[id] || 0,
          active_ms: {about: 90000, projects: 30000, contact: 20000}[id] || 0
        }
      ])),
      projects: {tas360: {visible_sessions: 4, open_sessions: 3, clicks: 5}},
      contacts: {email: 2}, placements: {contact: 2}, link_types: {website: 5},
      devices: {desktop: {sessions: 9, project_sessions: 3, contact_sessions: 2}},
      browsers: {chrome: {sessions: 9, project_sessions: 3, contact_sessions: 2}},
      achievements: {}, experience: {}, exits: {}, errors: {}, error_returns: {},
      interactive: {
        meo_clicks: 0, meo_sessions: 0, theme_opens: 0, theme_changes: 0,
        theme_saves: 0, theme_cancels: 0, sidebar_actions: 0
      },
      insights: []
    };
    const meo = {
      coding_ms: 60000, pets: 3, admirers: 1, sessions: 2,
      conversion_sessions: 0, conversion_rate: 0, distractions_per_minute: 3,
      own_document_ms: 0,
      meo_clock: {baseline_ms: 60000, session_ms: 0, own_document_ms: 0}
    };
    const mockApi = async route => {
      const request = route.request();
      const url = new URL(request.url());
      const file = url.pathname.split("/").pop();
      const key = request.method() + " " + file;
      let body;
      switch (key) {
        case "POST events.php":
          body = {accepted: request.postDataJSON().events.map(event => event.id), current: null};
          break;
        case "POST current.php":
          body = {current: null};
          break;
        case "POST meo.php":
        case "GET meo.php":
          body = {...meo, updated_at: new Date().toISOString()};
          break;
        case "GET analytics.php":
          body = {...report, period: Number(url.searchParams.get("days") || 7), updated_at: new Date().toISOString()};
          break;
        case "GET events.php":
          body = {events: [], next: null};
          break;
        case "GET sessions.php":
          body = {sessions: [], next: null};
          break;
        default:
          unexpectedApi.push(key);
          await route.fulfill({status: 501, contentType: "application/json",
            body: JSON.stringify({error: "Unexpected mocked API request: " + key})});
          return;
      }
      await route.fulfill({contentType: "application/json", body: JSON.stringify(body)});
    };
    await context.route("**/api/**", mockApi);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const active = () => page.locator("main.workspace > section:not([hidden])").getAttribute("id");
    const check = async id => {
      await page.waitForFunction(id => document.querySelector("main.workspace > section:not([hidden])")?.id === id, id);
      assert.equal(await active(), id);
      assert.equal(new URL(page.url()).pathname, pathFor(id));
      assert.equal(new URL(page.url()).hash, "");
      assert.equal(await page.locator(".nav-links a[aria-current=page]").getAttribute("id"), "nav-" + id);
      const metadata = await page.evaluate(id => {
        const expected = JSON.parse(document.getElementById("portfolio-pages").textContent)[id];
        return {
          expected, title: document.title,
          description: document.querySelector('meta[name="description"]').content,
          robots: document.querySelector('meta[name="robots"]').content,
          canonical: document.querySelector('link[rel="canonical"]').href,
          ogUrl: document.querySelector('meta[property="og:url"]').content,
          image: document.querySelector('meta[property="og:image"]').content,
          schema: JSON.parse(document.getElementById("structured-data").textContent)
        };
      }, id);
      assert.equal(metadata.title, metadata.expected.title);
      assert.equal(metadata.description, metadata.expected.description);
      assert.equal(metadata.robots, metadata.expected.robots);
      assert.equal(metadata.canonical, metadata.expected.canonical);
      assert.equal(metadata.ogUrl, metadata.expected.canonical);
      assert.equal(metadata.image, metadata.expected.image);
      assert.deepEqual(metadata.schema, metadata.expected.schema);
      if (id === "analytics") await assertAnalyticsLoaded(page);
    };
    for (const id of sections) {
      await page.goto(BASE + "?utm_source=legacy&ref=shared#" + id);
      await check(id);
      assert.equal(new URL(page.url()).search, "?utm_source=legacy&ref=shared");
      await page.reload();
      await check(id);
      await page.goto(new URL(id === "about" ? "" : id + "/", BASE).href);
      await check(id);
    }
    await page.goto(BASE + "?utm_source=legacy#about");
    await check("about");
    await page.evaluate(() => { window.navigationDocumentMarker = "same document"; });
    await page.locator("#nav-projects").click();
    await check("projects");
    assert.equal(await page.evaluate(() => window.navigationDocumentMarker), "same document");
    assert.equal(new URL(page.url()).search, "?utm_source=legacy");
    await page.locator("#nav-contact").click();
    await check("contact");
    await page.goBack(); await check("projects");
    await page.goBack(); await check("about");
    await page.goForward(); await check("projects");
    await page.keyboard.press("Control+4"); await check("skills");
    await page.evaluate(() => { location.hash = "analytics"; }); await check("analytics");
    // Native new-tab links must resolve to independently rendered pages.
    assert.equal(new URL(await page.locator("#nav-contact").getAttribute("href"), page.url()).pathname, pathFor("contact"));
    await page.goto(BASE + "index.html?ref=old-file#analytics"); await check("analytics");
    assert.equal(new URL(page.url()).search, "?ref=old-file");
    await page.goto(BASE + "#about"); await check("about");
    await page.screenshot({path: require("node:path").resolve(__dirname, "../.dev/seo-qa-desktop.png")});
    await context.close();

    const mobile = await browser.newContext({viewport: {width: 390, height: 844}});
    await mobile.addInitScript(() => { navigator.sendBeacon = () => true; });
    await mobile.route("**/api/**", mockApi);
    const mobilePage = await mobile.newPage();
    mobilePage.on("pageerror", error => errors.push(error.message));
    await mobilePage.goto(BASE + "#analytics");
    await mobilePage.waitForFunction(() => location.pathname.endsWith("/analytics/"));
    await assertAnalyticsLoaded(mobilePage);
    assert.equal(await mobilePage.locator(".mobile-section-toggle span").textContent(), "Analytics");
    await mobilePage.locator(".mobile-section-toggle").click();
    await mobilePage.locator("#nav-contact").click();
    assert.equal(new URL(mobilePage.url()).pathname, pathFor("contact"));
    assert.equal(await mobilePage.locator("#contact").isVisible(), true);
    assert.equal(await mobilePage.locator(".mobile-section-toggle").getAttribute("aria-expanded"), "false");
    await mobilePage.goBack();
    assert.equal(new URL(mobilePage.url()).pathname, pathFor("analytics"));
    await mobilePage.waitForFunction(() => !document.body.classList.contains("mobile-drawer-open"));
    await assertAnalyticsLoaded(mobilePage);
    await mobilePage.screenshot({animations: "disabled", path: require("node:path").resolve(__dirname, "../.dev/seo-qa-mobile.png")});
    await mobile.close();

    const plain = await browser.newContext({javaScriptEnabled: false});
    for (const id of sections) {
      const page = await plain.newPage();
      const response = await page.goto(new URL(id === "about" ? "" : id + "/", BASE).href);
      assert.equal(response.status(), 200);
      assert.equal(await page.locator("main.workspace > section:not([hidden])").getAttribute("id"), id);
      assert.equal(await page.locator(".nav-links a[aria-current=page]").getAttribute("id"), "nav-" + id);
      // Themes, assets and native navigation must work on nested routes.
      const css = await page.locator('link[href^="styles.css"]').evaluate(el => el.sheet !== null);
      assert(css, "Styles must resolve on " + id);
      await page.close();
    }
    await plain.close();
    const plainMobile = await browser.newContext({javaScriptEnabled: false, viewport: {width: 390, height: 844}});
    const plainPage = await plainMobile.newPage();
    await plainPage.goto(new URL("skills/", BASE).href);
    assert.equal(await plainPage.locator(".mobile-section-toggle span").textContent(), "Skills");
    assert.equal(await plainPage.locator("#nav-about").isVisible(), true);
    await plainPage.locator("#nav-about").click();
    assert.equal(await plainPage.locator("#about").isVisible(), true);
    await plainMobile.close();
    assert.deepEqual(unexpectedApi, [], "Every API request must use an explicit fixture");
    assert.deepEqual(errors, []);
    console.log("PASS: six legacy links, queries, reloads, direct routes without JS, in-page navigation, Back/Forward, keyboard, mobile, hash changes matching SEO metadata and successfully loaded Analytics");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
