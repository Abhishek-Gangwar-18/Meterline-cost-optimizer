import { chromium } from "playwright";

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const payload = Buffer.from(
  JSON.stringify({
    lines: [
      {
        id: "small",
        label: "Ticket tagging",
        modelId: "gpt-6-luna",
        requestsPerMonth: 500,
        avgInputTokens: 300,
        avgOutputTokens: 100,
        taskType: "classification",
        quality: "cheapest",
        prefixShare: 0.2,
        batchableShare: 0,
      },
    ],
  }),
).toString("base64url");

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
await page.goto(`${BASE}/report?d=${payload}`, { waitUntil: "networkidle" });
console.log("heading:", await page.locator("h1").first().innerText());
const banner = await page.locator("section").filter({ hasText: "no meaningful saving" }).count();
console.log("honest banner:", banner);
await page.getByLabel("Email for price-drop alerts").fill("alerts@example.com");
await page.getByRole("button", { name: /Tell me when prices drop/ }).click();
await page.waitForTimeout(800);
console.log("confirmation:", (await page.locator("[aria-live='polite']").allInnerTexts()).join(" | "));
await page.screenshot({ path: "/downloads/meterline-shots/08-efficient.png", fullPage: true });
await browser.close();
