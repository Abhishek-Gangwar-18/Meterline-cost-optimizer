import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RateLimiter } from "../intake/limits";
import { runLeadCapture, type LeadDeps } from "../leads/handler";
import { LogEmailSender, type EmailMessage, type EmailSender } from "../leads/email";
import { FileLeadStore, MemoryLeadStore } from "../leads/store";
import { encodeWorkload } from "../workload";

const PAYLOAD = encodeWorkload({
  lines: [
    {
      id: "a",
      label: "Support chat",
      modelId: "gpt-6.3-astra",
      requestsPerMonth: 40_000,
      avgInputTokens: 1_200,
      avgOutputTokens: 350,
      taskType: "chat",
      quality: "good_enough",
      prefixShare: 0.5,
      batchableShare: 0,
    },
  ],
});

function lead(overrides: Record<string, unknown> = {}) {
  return { email: "dev@example.com", payload: PAYLOAD, website: "", ...overrides };
}

function deps(overrides: Partial<LeadDeps> = {}): LeadDeps & { sent: EmailMessage[] } {
  const sent: EmailMessage[] = [];
  const email: EmailSender = {
    name: "fake",
    async send(message) {
      sent.push(message);
      return "sent";
    },
  };
  const base: LeadDeps = {
    store: new MemoryLeadStore(),
    email,
    limiter: new RateLimiter(5, 60_000),
    siteUrl: "https://example.test",
    ...overrides,
  };
  return Object.assign(base, { sent });
}

describe("lead capture", () => {
  it("stores a valid lead and sends one email with the report link", async () => {
    const d = deps();
    const { status, body } = await runLeadCapture(lead({ company: "Acme", role: "CTO" }), { ip: "1.1.1.1" }, d);
    expect(status).toBe(200);
    expect(body.ok).toBe(true);
    if (!body.ok) return;
    expect(body.email).toBe("sent");
    expect(await d.store.count()).toBe(1);
    expect(d.sent).toHaveLength(1);
    expect(d.sent[0]?.to).toBe("dev@example.com");
    expect(d.sent[0]?.text).toContain("https://example.test/report?d=");
  });

  it("rejects a malformed email before touching the store", async () => {
    const d = deps();
    const { status, body } = await runLeadCapture(lead({ email: "not-an-email" }), { ip: "1.1.1.1" }, d);
    expect(status).toBe(400);
    expect(body.ok).toBe(false);
    expect(await d.store.count()).toBe(0);
  });

  it("rejects a payload that is not a valid report", async () => {
    const d = deps();
    const { status, body } = await runLeadCapture(lead({ payload: "garbage" }), { ip: "1.1.1.1" }, d);
    expect(status).toBe(400);
    if (body.ok) throw new Error("expected failure");
    expect(body.reason).toBe("bad_report");
    expect(d.sent).toHaveLength(0);
  });

  it("silently drops a bot that fills the honeypot", async () => {
    const d = deps();
    const { status, body } = await runLeadCapture(lead({ website: "spam" }), { ip: "1.1.1.1" }, d);
    expect(status).toBe(200);
    if (!body.ok) throw new Error("expected success shape");
    expect(body.email).toBe("skipped");
    expect(await d.store.count()).toBe(0);
    expect(d.sent).toHaveLength(0);
  });

  it("rate limits one connection to five saves an hour", async () => {
    const d = deps({ limiter: new RateLimiter(2, 60_000) });
    const first = await runLeadCapture(lead({ email: "a@example.com" }), { ip: "2.2.2.2" }, d);
    const second = await runLeadCapture(lead({ email: "b@example.com" }), { ip: "2.2.2.2" }, d);
    const third = await runLeadCapture(lead({ email: "c@example.com" }), { ip: "2.2.2.2" }, d);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
  });

  it("does not store or resend when the same email saves the same report twice", async () => {
    const d = deps();
    const first = await runLeadCapture(lead(), { ip: "3.3.3.3" }, d);
    const second = await runLeadCapture(lead(), { ip: "3.3.3.3" }, d);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    if (!second.body.ok) throw new Error("expected success");
    expect(second.body.duplicate).toBe(true);
    expect(await d.store.count()).toBe(1);
    expect(d.sent).toHaveLength(1);
  });

  it("keeps the lead and tells the truth when the email provider fails", async () => {
    const d = deps({
      email: {
        name: "broken",
        async send() {
          throw new Error("provider down");
        },
      },
    });
    const { status, body } = await runLeadCapture(lead(), { ip: "4.4.4.4" }, d);
    expect(status).toBe(200);
    if (!body.ok) throw new Error("expected success");
    expect(body.email).toBe("skipped");
    expect(body.message).toContain("could not be sent");
    expect(await d.store.count()).toBe(1);
  });

  it("returns 503 when the store itself fails", async () => {
    const d = deps({
      store: {
        name: "broken",
        async has() {
          return false;
        },
        async save() {
          throw new Error("db down");
        },
        async count() {
          return 0;
        },
      },
    });
    const { status, body } = await runLeadCapture(lead(), { ip: "5.5.5.5" }, d);
    expect(status).toBe(503);
    if (body.ok) throw new Error("expected failure");
    expect(body.reason).toBe("store_error");
  });
});

describe("lead stores", () => {
  it("persists leads to disk and reads them back in a new instance", async () => {
    const dir = await mkdtemp(join(tmpdir(), "meterline-leads-"));
    const store = new FileLeadStore(dir);
    expect(await store.has("dev@example.com", "hash-1", "report")).toBe(false);
    await store.save({
      id: "lead-1",
      email: "dev@example.com",
      company: "Acme",
      role: "CTO",
      spendBand: "2000_10000",
      wantsCall: true,
      source: "report",
      createdAt: new Date().toISOString(),
      payloadHash: "hash-1",
      monthlySaving: 2485,
      annualSaving: 29826,
    });

    const reopened = new FileLeadStore(dir);
    expect(await reopened.has("dev@example.com", "hash-1", "report")).toBe(true);
    expect(await reopened.count()).toBe(1);

    const raw = await readFile(join(dir, "leads.jsonl"), "utf8");
    expect(raw.trim().split("\n")).toHaveLength(1);
  });

  it("records a price-alert signup as its own source with its own email", async () => {
    const d = deps();
    const { status, body } = await runLeadCapture(
      lead({ email: "alert@example.com", source: "price_alerts" }),
      { ip: "6.6.6.6" },
      d,
    );
    expect(status).toBe(200);
    if (!body.ok) throw new Error("expected success");
    expect(d.sent[0]?.subject).toContain("prices drop");
    expect(d.sent[0]?.text).toContain("https://example.test/report?d=");
  });

  it("keeps the two sources apart for the same email and report", async () => {
    const d = deps();
    await runLeadCapture(lead({ email: "both@example.com" }), { ip: "7.7.7.7" }, d);
    const alert = await runLeadCapture(
      lead({ email: "both@example.com", source: "price_alerts" }),
      { ip: "7.7.7.7" },
      d,
    );
    expect(alert.status).toBe(200);
    if (!alert.body.ok) throw new Error("expected success");
    expect(alert.body.duplicate).toBe(false);
    expect(await d.store.count()).toBe(2);
  });

  it("writes an outbox entry when the email sender only logs", async () => {
    const dir = await mkdtemp(join(tmpdir(), "meterline-outbox-"));
    const sender = new LogEmailSender(dir);
    const outcome = await sender.send({
      to: "dev@example.com",
      subject: "Your report",
      text: "hello",
      html: "<p>hello</p>",
    });
    expect(outcome).toBe("logged");
    const raw = await readFile(join(dir, "outbox.jsonl"), "utf8");
    expect(raw).toContain("dev@example.com");
  });
});
