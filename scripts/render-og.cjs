// Regenerate tracked social previews locally; not a deployment/build step.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const {mkdir} = require("node:fs/promises");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_PATH || undefined, headless: true, args: ["--no-sandbox"]});
  try {
    const page = await browser.newPage({viewport: {width: 1200, height: 630}, deviceScaleFactor: 1});
    const output = path.resolve(__dirname, "../assets/og");
    await mkdir(output, {recursive: true});
    for (const id of ["about", "projects", "experience", "skills", "contact"]) {
      const url = pathToFileURL(path.resolve(__dirname, "og-preview.html"));
      url.searchParams.set("section", id);
      await page.goto(url.href);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(image => image.decode()));
      });
      await page.screenshot({path: path.join(output, id + ".png"), animations: "disabled"});
    }
    console.log("Generated five 1200×630 social previews in assets/og/");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
