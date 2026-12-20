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

// Plain-English intake, review step
await page
  .getByLabel("Describe your LLM workload")
  .fill(
    "We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets.",
  );
await page.getByRole("button", { name: /Extract workload/ }).click();
await page.getByRole("heading", { name: /Check these before we price anything/ }).waitFor({ timeout: 15000 });
await page.screenshot({ path: `${OUT}/06-intake-review.png`, fullPage: true });
await page.getByRole("button", { name: /^Discard$/ }).click();

// Manual two-line workload
await page.getByRole("button", { name: /Add another line/ }).click();
const cards = page.locator("form .card");
await cards.nth(1).getByLabel("Name this line").fill("Nightly ticket tagging");
await cards.nth(1).getByLabel("Task type").selectOption("classification");
await cards.nth(1).getByLabel("Quality requirement").selectOption("cheapest");
await cards.nth(1).getByLabel("Requests / month").fill("200000");
await cards.nth(1).getByLabel("Avg input tokens").fill("800");
await cards.nth(1).getByLabel("Avg output tokens").fill("40");
await cards.nth(1).getByLabel("Repeated prefix").fill("20");
await cards.nth(1).getByLabel("Can wait 24h").fill("100");
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/02-form-two-lines.png`, fullPage: true });

await page.getByRole("button", { name: /Calculate my savings/ }).click();
await page.waitForURL(/\/report/);
await page.waitForTimeout(600);
await page.screenshot({ path: `${OUT}/03-report.png`, fullPage: true });
await page
  .locator('section[aria-labelledby="lead-heading"]')
  .screenshot({ path: `${OUT}/07-lead-capture.png` });
console.log("report url:", page.url());

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
const mpage = await mobile.newPage();
await mpage.goto(page.url(), { waitUntil: "networkidle" });
await mpage.screenshot({ path: `${OUT}/04-report-mobile.png`, fullPage: false });

const pricing = await ctx.newPage();
await pricing.goto(`${BASE}/pricing`, { waitUntil: "networkidle" });
await pricing.screenshot({ path: `${OUT}/05-pricing.png`, fullPage: false });

await browser.close();
