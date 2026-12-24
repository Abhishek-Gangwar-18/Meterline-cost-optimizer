import { chromium } from "playwright";
import { rename, readdir, mkdir } from "node:fs/promises";

/**
 * Records a short demo of the main path: plain-English intake, the review step,
 * the report, and the email capture. Output: docs/demo.webm, linked from the
 * README as the demo video.
 */

const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3100";
const TMP = "/tmp/meterline-video";
await mkdir(TMP, { recursive: true });

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  recordVideo: { dir: TMP, size: { width: 1280, height: 800 } },
});
const page = await ctx.newPage();
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForTimeout(800);

await page
  .getByLabel("Describe your LLM workload")
  .fill("Support bot on GPT-4-class, 40k chats a month, long system prompt, nightly job tagging 200k tickets.");
await page.waitForTimeout(400);
await page.getByRole("button", { name: /Extract workload/ }).click();
await page.getByRole("heading", { name: /Check these before we price anything/ }).waitFor({ timeout: 15000 });
await page.waitForTimeout(1800);
await page.getByRole("button", { name: /Use these lines/ }).click();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: /Calculate my savings/ }).click();
await page.waitForURL(/\/report/, { timeout: 15000 });
await page.waitForTimeout(2500);
await page.evaluate(() => window.scrollBy(0, 900));
await page.waitForTimeout(1500);
await page.getByLabel("Email", { exact: true }).fill("dev@example.com");
await page.getByRole("button", { name: /Email me the report/ }).click();
await page.waitForTimeout(1500);

const video = page.video();
await ctx.close();
await browser.close();
const path = await video.path();
const webm = "/home/sandbox/meterline/docs/demo.webm";
await rename(path, webm);
// GitHub plays mp4 inline and it is a tenth of the size.
const { execFileSync } = await import("node:child_process");
const ffmpegCandidates = ["ffmpeg", "/opt/instinct/media/bin/ffmpeg"];
for (const ffmpeg of ffmpegCandidates) {
  try {
    execFileSync(ffmpeg, [
    "-y", "-v", "error", "-i", webm, "-c:v", "libx264", "-preset", "veryfast",
      "-crf", "30", "-pix_fmt", "yuv420p", "-an", "/home/sandbox/meterline/docs/demo.mp4",
    ]);
    const { unlink } = await import("node:fs/promises");
    await unlink(webm);
    break;
  } catch {
    console.warn(`ffmpeg not available at ${ffmpeg}`);
  }
}
const files = await readdir("/home/sandbox/meterline/docs");
console.log("video:", files);
