// Run with an existing Playwright installation; mocks never write visitor events to the database.
const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const BASE = process.env.ANALYTICS_BASE || process.env.SEO_BASE || "http://localhost:8089/fredrin/";
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser;
const json = (route, body, status = 200) => route.fulfill({status, contentType: "application/json", body: JSON.stringify(body)});
const meo = {coding_ms: 0, pets: 0, admirers: 0, conversion_sessions: 0, sessions: 0, meo_clock: {baseline_ms:0,session_ms:0,own_document_ms:0}, distractions_per_minute: null};

async function fixture({seed, reject, clock = false} = {}) {
  const context = await browser.newContext({viewport: {width: 1440, height: 1000}});
  // Page-close beacons can outlive Playwright routing; keep those mocked too.
  await context.addInitScript(() => { navigator.sendBeacon = () => true; });
  if (seed) await context.addInitScript(seed);
  const packets = [];
  await context.route(BASE + "navigation.js*", route => route.fulfill({contentType: "text/javascript", body: ""}));
  await context.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/events.php") && request.method() === "POST") {
      const body = request.postDataJSON();
      packets.push(body);
      if (reject && await reject(route, body, packets)) return;
      return json(route, {accepted: body.events.map(event => event.id), current: null});
    }
    if (path.endsWith("/current.php")) return json(route, {current: null});
    if (path.endsWith("/meo.php")) return json(route, meo);
    throw new Error("Unexpected clock-test API request: " + request.method() + " " + path);
  });
  const page = await context.newPage();
  if (clock) await page.clock.install({time: new Date()});
  await page.goto(BASE + "#about");
  await page.evaluate(async () => {
    const {initNavigation} = await import("./js/navigation.js");
    const {initCat} = await import("./js/cat.js");
    const {initAnalytics} = await import("./js/analytics.js");
    window.nav = initNavigation(); initCat(); window.tracker = initAnalytics(window.nav);
  });
  await page.locator("#about .about-illustration").scrollIntoViewIfNeeded();
  await page.bringToFront();
  await page.waitForFunction(() => Boolean(localStorage.getItem("vladlin-analytics-v1")));
  return {context, page, packets};
}
async function drain(page) {
  await page.evaluate(() => window.tracker.flush());
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem("vladlin-event-queue-v1") || "[]").length === 0);
}
async function stableSessionClock() {
  const records=new Map();
  let other=0;
  const base=3600000;
  const sum=record=>[...record.docs.values()].reduce((a,b)=>a+b,0);
  const global=()=>base+other+[...records.values()].reduce((total,record)=>total+sum(record),0);
  const {context,page}=await fixture({clock:true,reject:async(route,body)=>{
    if(!records.has(body.session))records.set(body.session,{baseline:global(),docs:new Map()});
    const record=records.get(body.session);
    for(const event of body.events)if(event.name==="meo_coding_update"){
      const p=event.properties;record.docs.set(p.document_id,Math.max(record.docs.get(p.document_id)||0,p.coding_ms));
    }
    await json(route,{accepted:body.events.map(e=>e.id),current:null});return true;
  }});
  let hold=false,held=null,readDelay=0;
  await page.route("**/api/meo.php",async route=>{
    const body=route.request().postDataJSON(),record=records.get(body.session);
    const response={...meo,coding_ms:global(),meo_clock:record?{
      baseline_ms:record.baseline,session_ms:sum(record),own_document_ms:record.docs.get(body.document)||0
    }:null};
    if(hold){hold=false;held={route,response};return;}
    if(readDelay){const delay=readDelay;readDelay=0;await pause(delay);}
    return json(route,response);
  });
  const initialize=()=>page.evaluate(async()=>{
    const {initNavigation}=await import("./js/navigation.js");
    const {initCat}=await import("./js/cat.js");
    const {initAnalytics}=await import("./js/analytics.js");
    window.nav=initNavigation();initCat();window.tracker=initAnalytics(window.nav);
  });
  const readClock=()=>page.evaluate(()=>window.tracker.meoClock());
  const sync=async()=>{await page.evaluate(()=>window.tracker.loadMeo());await drain(page);await page.evaluate(()=>window.tracker.loadMeo());};
  try{
    await page.evaluate(()=>window.nav.navigate("analytics"));
    await page.locator(".meo-cat-preview").scrollIntoViewIfNeeded();
    await sync();
    await page.clock.runFor(12000);
    await sync();
    let clock=await readClock();
    assert(clock.total>10000);
    assert(Math.abs(clock.displayTotal-base-clock.total)<5,"Only this session advances the initial total");
    const before=clock;
    other=90000;
    readDelay=80;
    await page.evaluate(()=>window.tracker.loadMeo());
    clock=await readClock();
    assert(clock.total>before.total,"The cat must keep coding while a response is delayed");
    // The cat keeps coding during the request. Compare the offset, not
    // absolute values that legitimately advance between browser round trips.
    assert.equal(clock.displayTotal-clock.total,before.displayTotal-before.total,
      "Other visitors cannot jump the clock on refresh");
    await page.clock.runFor(100);
    assert((await readClock()).total>=clock.total,"Local coding time continues after refresh");

    // An old response can arrive after a newer confirmed document/session total.
    hold=true;
    await page.evaluate(()=>{window.pendingMeo=window.tracker.loadMeo();});
    for(let i=0;i<100&&!held;i++)await pause(10);
    assert(held);
    await page.clock.runFor(3000);await sync();
    const fresh=await readClock();
    await pause(60);
    await json(held.route,held.response);
    await page.evaluate(()=>window.pendingMeo);
    const afterStale=await readClock();
    assert.equal(afterStale.displayTotal-afterStale.total,fresh.displayTotal-fresh.total,
      "Delayed receipts cannot double-count acknowledged time");

    await sync();
    const oldIdentity=await page.evaluate(()=>JSON.parse(localStorage.getItem("vladlin-analytics-v1")).session.id);
    const oldDocument=(await readClock()).document;
    await page.reload();
    await initialize();await page.locator(".meo-cat-preview").scrollIntoViewIfNeeded();await sync();
    clock=await readClock();
    assert.notEqual(clock.document,oldDocument);
    assert(Math.abs(clock.displayTotal-(base+sum(records.get(oldIdentity))+Math.max(0,clock.total-(records.get(oldIdentity).docs.get(clock.document)||0))))<5,
      "Reload keeps the original baseline and the time from earlier documents");
    assert(clock.displayTotal<base+other,"Reload must not pull in another visitor's time");

    await page.evaluate(()=>{
      const key="vladlin-analytics-v1",identity=JSON.parse(localStorage.getItem(key));
      identity.session.last=Date.now()-31*60000;localStorage.setItem(key,JSON.stringify(identity));
    });
    await sync();
    const newIdentity=await page.evaluate(()=>JSON.parse(localStorage.getItem("vladlin-analytics-v1")).session.id);
    assert.notEqual(newIdentity,oldIdentity);
    await drain(page);
    const newRecord=records.get(newIdentity);
    assert(newRecord.baseline>=base+other+sum(records.get(oldIdentity)),"New session picks up the shared total");
    // Deliberately accrue time after the last receipt, before the next upload.
    await pause(60);
    const renewed=await readClock();
    const unacknowledged=Math.max(0,renewed.total-(newRecord.docs.get(renewed.document)||0));
    assert(unacknowledged>0,"Exercise a real pending-time remainder");
    assert.equal(renewed.displayTotal,newRecord.baseline+sum(newRecord)+unacknowledged,
      "A new session includes its own unacknowledged local time exactly once");
  }finally{if(held)await held.route.abort().catch(()=>{});await context.close();}
}

(async () => {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})
  });
  try {
    await stableSessionClock();
    console.log("PASS: Meo clock excludes other visitors, survives reload and stale responses, and includes pending local time after session rollover");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
