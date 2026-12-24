import { chromium } from "playwright";
const BASE = "http://127.0.0.1:3100";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.getByLabel("Name this line").first().fill("Persisted label");
await page.reload({ waitUntil: "networkidle" });
const persisted = await page.getByLabel("Name this line").first().inputValue();
console.log("persisted after reload:", JSON.stringify(persisted));

await page.getByRole("button", { name: /Calculate my savings/ }).click();
await page.waitForURL(/\/report/);
const h1 = (await page.locator("h1").first().innerText()).replace(/\s+/g, " ");
const stats = await page.locator("section[aria-label='Headline numbers'] p").allInnerTexts();
console.log("report h1:", h1);
console.log("stats:", stats.join(" | "));

const pricing = await ctx.newPage();
await pricing.goto(`${BASE}/pricing`, { waitUntil: "networkidle" });
const rows = await pricing.locator("tbody tr").count();
console.log("pricing rows:", rows);

// 404-ish check: a corrupted share link must render the friendly page, not a crash
const broken = await ctx.newPage();
const resp = await broken.goto(`${BASE}/report?d=broken`, { waitUntil: "networkidle" });
console.log("broken link status:", resp.status(), "| heading:", await broken.locator("h1").innerText());
console.log("console errors:", errors.length ? errors : "none");
await browser.close();
