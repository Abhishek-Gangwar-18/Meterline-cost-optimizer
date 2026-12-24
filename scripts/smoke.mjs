#!/usr/bin/env node
/**
 * Post-deploy smoke check.
 *
 *   npm run smoke -- https://your-domain
 *   npm run smoke -- https://your-domain --with-lead
 *
 * Proves the deployed app is alive end to end without needing an account. It
 * never sends email unless --with-lead is passed, and then only to Resend's
 * test address. Exits non-zero if any check fails, so it can gate a release.
 */

const args = process.argv.slice(2);
const base = (args.find((arg) => arg.startsWith("http")) ?? "").replace(/\/$/, "");
const withLead = args.includes("--with-lead");

if (!base) {
  console.error("usage: npm run smoke -- https://your-domain [--with-lead]");
  process.exit(2);
}

const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

const payload = Buffer.from(
  JSON.stringify({
    lines: [
      {
        id: "smoke",
        label: "Smoke test",
        modelId: "gpt-6.3-astra",
        requestsPerMonth: 40000,
        avgInputTokens: 1200,
        avgOutputTokens: 350,
        taskType: "chat",
        quality: "good_enough",
        prefixShare: 0.5,
        batchableShare: 0,
      },
    ],
  }),
).toString("base64url");

async function main() {
  const home = await fetch(`${base}/`);
  const homeHtml = await home.text();
  record("landing page renders", home.ok && homeHtml.includes("Find the floor"), `status ${home.status}`);

  const report = await fetch(`${base}/report?d=${payload}`);
  const reportHtml = await report.text();
  record(
    "report renders from a payload",
    report.ok && /Potential|savings|Optimised|You spend/i.test(reportHtml),
    `status ${report.status}`,
  );
  record("report has an OG image tag", /property="og:image"/.test(reportHtml));

  const og = await fetch(`${base}/api/og?d=${payload}`);
  const ogBuffer = await og.arrayBuffer();
  record(
    "OG image is a real PNG",
    og.ok && (og.headers.get("content-type") ?? "").includes("image/png") && ogBuffer.byteLength > 10_000,
    `${ogBuffer.byteLength} bytes`,
  );

  const created = await fetch(`${base}/api/reports`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ d: payload }),
  });
  const createdBody = await created.json().catch(() => ({}));
  record("short link created", created.status === 201 && Boolean(createdBody.slug), `status ${created.status}`);
  if (createdBody.slug) {
    const short = await fetch(`${base}/r/${createdBody.slug}`);
    record("short link resolves", short.ok, `status ${short.status}`);
  }

  const badLead = await fetch(`${base}/api/leads`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "not-an-email", payload }),
  });
  record("lead validation rejects a bad email", badLead.status === 400, `status ${badLead.status}`);

  if (withLead) {
    const lead = await fetch(`${base}/api/leads`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "delivered@resend.dev", payload, company: "Smoke test" }),
    });
    const leadBody = await lead.json().catch(() => ({}));
    record(
      "lead capture accepted",
      lead.ok && leadBody.ok === true,
      `status ${lead.status}, email: ${leadBody.email ?? "?"}`,
    );
    record(
      "email was actually sent (not logged)",
      leadBody.email === "sent",
      leadBody.email === "sent" ? "resend accepted the message" : "logged: no email provider configured",
    );
  }

  const intake = await fetch(`${base}/api/intake`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text: "support bot, 40k chats a month, long system prompt" }),
  });
  const intakeBody = await intake.json().catch(() => ({}));
  const intakeOk = intake.status === 200 && intakeBody.ok === true;
  const intakeUnavailable = intake.status === 503;
  record(
    "intake is configured or cleanly unavailable",
    intakeOk || intakeUnavailable,
    `status ${intake.status}, provider: ${intakeBody.provider ?? intakeBody.reason ?? "?"}`,
  );
  if (intakeOk && intakeBody.provider === "stub") {
    record("intake is NOT on the stub in production", false, "provider=stub: set a real provider");
  }

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) process.exit(1);
}

main().catch((error) => {
  console.error("smoke check crashed:", error);
  process.exit(1);
});
