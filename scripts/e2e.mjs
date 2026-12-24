import { chromium } from "playwright";

/**
 * End-to-end check of the main path: plain-English intake -> review -> manual
 * edit -> report -> short link -> OG tags. Exits non-zero on the first failure,
 * so CI or a human can run it with `npm run test:e2e` against a running server.
 */

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const failures = [];

function check(name, condition, detail = "") {
  if (condition) {
    console.log(`PASS ${name}`);
  } else {
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
    failures.push(name);
  }
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("pageerror", (error) => consoleErrors.push(String(error)));

// 1. Landing page renders the intake box and the manual form.
await page.goto(BASE, { waitUntil: "networkidle" });
check("landing heading", (await page.locator("h1").first().innerText()).includes("Find the floor"));
check("intake box present", (await page.getByLabel("Describe your LLM workload").count()) === 1);
check("manual form present", (await page.getByLabel("Name this line").count()) >= 1);

// 2. Intake with the local stub provider, then the review step.
await page
  .getByLabel("Describe your LLM workload")
  .fill("Support bot on a frontier model, 40k chats a month, long system prompt, nightly tagging of 200k tickets.");
await page.getByRole("button", { name: /Extract workload/ }).click();
const reviewHeading = page.getByRole("heading", { name: /Check these before we price anything/ });
let reviewShown = true;
try {
  await reviewHeading.waitFor({ timeout: 15000 });
} catch {
  reviewShown = false;
}
check("intake returns a review step", reviewShown);
if (reviewShown) {
  check("inferred fields are marked", (await page.getByText("inferred", { exact: false }).count()) > 0);
  await page.getByRole("button", { name: /Use these lines/ }).click();
  await page.waitForTimeout(300);
  const labels = await page.getByLabel("Name this line").evaluateAll((els) => els.map((el) => el.value));
  check("extracted lines landed in the form", labels.some((label) => label.length > 0), labels.join(" | "));
}

// 3. Report.
await page.getByRole("button", { name: /Calculate my savings/ }).click();
await page.waitForURL(/\/report/, { timeout: 15000 });
const reportH1 = await page.locator("h1").first().innerText();
check("report headline has a number", /\$[\d,]+/.test(reportH1), reportH1);
const stats = await page.locator("section[aria-label='Headline numbers'] p").allInnerTexts();
check("three headline stats", stats.filter((s) => s.includes("$")).length >= 3, stats.join(" | "));

// 4. OG and Twitter tags point at a generated image.
const html = await page.content();
check("og:image present", /property="og:image"/.test(html));
check("twitter card present", /name="twitter:card"/.test(html) && /summary_large_image/.test(html));

// 5. Lead capture.
await page.getByLabel("Email", { exact: true }).fill("dev@example.com");
await page.getByLabel(/Company/).fill("Acme");
await page.getByRole("button", { name: /Email me the report/ }).click();
let leadSaved = true;
try {
  await page.getByRole("heading", { name: "Saved" }).waitFor({ timeout: 10000 });
} catch {
  leadSaved = false;
}
check("lead capture saves the report", leadSaved);

// 6. Short link round trip.
const payload = new URL(page.url()).searchParams.get("d");
const created = await ctx.request.post(`${BASE}/api/reports`, { data: { d: payload } });
const createdBody = await created.json();
check("short link created", created.status() === 201 && typeof createdBody.slug === "string");
if (createdBody.slug) {
  const shortPage = await ctx.newPage();
  const response = await shortPage.goto(`${BASE}/r/${createdBody.slug}`, { waitUntil: "networkidle" });
  check("short link renders the report", response?.status() === 200 && /\$/.test(await shortPage.locator("h1").first().innerText()));
}

// 7. A corrupted payload falls back instead of crashing.
const broken = await ctx.newPage();
const brokenResponse = await broken.goto(`${BASE}/report?d=not-a-payload`, { waitUntil: "networkidle" });
check("corrupt link handled", brokenResponse?.status() === 200 && /did not decode/.test(await broken.locator("h1").innerText()));

check("no page errors", consoleErrors.length === 0, consoleErrors.join(" | "));

await browser.close();
if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nall end-to-end checks passed");
