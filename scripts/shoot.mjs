import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const OUT = "/downloads/meterline-shots";

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByLabel("Name this line").first().fill("Support chat");
await page.screenshot({ path: `${OUT}/01-form.png`, fullPage: true });

await page.getByRole("button", { name: /Add another line/ }).click();
const second = page.locator("fieldset").nth(1);
await second.getByLabel("Name this line").fill("Nightly ticket tagging");
await second.getByLabel("Task type").selectOption("classification");
await second.getByLabel("Quality requirement").selectOption("cheapest");
await second.getByLabel("Requests / month").fill("200000");
await second.getByLabel("Avg input tokens").fill("800");
await second.getByLabel("Avg output tokens").fill("40");
await second.getByLabel("Repeated prefix").fill("20");
await second.getByLabel("Can wait 24h").fill("100");
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/02-form-two-lines.png`, fullPage: true });

await page.getByRole("button", { name: /Calculate my savings/ }).click();
await page.waitForURL(/\/report/);
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/03-report.png`, fullPage: true });
console.log("report url:", page.url());

// Mobile view of the report
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
const mpage = await mobile.newPage();
await mpage.goto(page.url(), { waitUntil: "networkidle" });
await mpage.screenshot({ path: `${OUT}/04-report-mobile.png`, fullPage: false });

const pricing = await ctx.newPage();
await pricing.goto(`${BASE}/pricing`, { waitUntil: "networkidle" });
await pricing.screenshot({ path: `${OUT}/05-pricing.png`, fullPage: false });

await browser.close();
