
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FileReportStore,
  MemoryReportStore,
  SupabaseReportStore,
  reportStoreFromEnv,
} from "../report-store";

describe("report stores", () => {
  it("keeps a short link alive across a restart when backed by a file", async () => {
    const dir = await mkdtemp(join(tmpdir(), "meterline-reports-"));
    const store = new FileReportStore(dir);
    const slug = await store.put("payload-one");

    expect(slug).toMatch(/^[a-z2-9]{10}$/);

    const reopened = new FileReportStore(dir);
    expect(await reopened.get(slug)).toBe("payload-one");
  });

  it("expires a memory entry after its TTL", async () => {
    let now = 1_000;
    const store = new MemoryReportStore(60_000, 10, () => now);
    const slug = await store.put("payload-two");

    expect(await store.get(slug)).toBe("payload-two");

    now += 61_000;

    expect(await store.get(slug)).toBeNull();
  });

  it("saves a report to Supabase and retrieves it by slug", async () => {
    let savedSlug = "";
    let savedPayload = "";

    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);

      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as {
          slug: string;
          payload: string;
          created_at: string;
        };

        savedSlug = body.slug;
        savedPayload = body.payload;

        return new Response(null, { status: 201 });
      }

      expect(url).toContain("/rest/v1/reports?");
      expect(url).toContain(`slug=eq.${savedSlug}`);

      return new Response(
        JSON.stringify([
          {
            payload: savedPayload,
            created_at: "2026-12-24T10:00:00.000Z",
          },
        ]),
        { status: 200 },
      );
    };

    const store = new SupabaseReportStore(
      "https://example.supabase.co",
      "test-secret",
      "reports",
      7 * 24 * 60 * 60 * 1000,
      () => Date.parse("2026-12-24T12:00:00.000Z"),
      fetchMock,
    );

    const slug = await store.put("payload-three");

    expect(slug).toMatch(/^[a-z2-9]{10}$/);
    expect(savedPayload).toBe("payload-three");
    expect(await store.get(slug)).toBe("payload-three");
  });

  it("returns null when a Supabase report does not exist", async () => {
    const fetchMock: typeof fetch = async () =>
      new Response(JSON.stringify([]), { status: 200 });

    const store = new SupabaseReportStore(
      "https://example.supabase.co",
      "test-secret",
      "reports",
      undefined,
      undefined,
      fetchMock,
    );

    expect(await store.get("missing123")).toBeNull();
  });

  it("returns null when a Supabase report has expired", async () => {
    const fetchMock: typeof fetch = async () =>
      new Response(
        JSON.stringify([
          {
            payload: "old-payload",
            created_at: "2026-12-10T10:00:00.000Z",
          },
        ]),
        { status: 200 },
      );

    const store = new SupabaseReportStore(
      "https://example.supabase.co",
      "test-secret",
      "reports",
      7 * 24 * 60 * 60 * 1000,
      () => Date.parse("2026-12-24T12:00:00.000Z"),
      fetchMock,
    );

    expect(await store.get("expired123")).toBeNull();
  });

  it("throws when Supabase rejects a report insert", async () => {
    const fetchMock: typeof fetch = async () =>
      new Response("Database unavailable", { status: 500 });

    const store = new SupabaseReportStore(
      "https://example.supabase.co",
      "test-secret",
      "reports",
      undefined,
      undefined,
      fetchMock,
    );

    await expect(store.put("payload-four")).rejects.toThrow(
      "Supabase report insert failed: 500",
    );
  });

  it("throws when Supabase rejects a report lookup", async () => {
    const fetchMock: typeof fetch = async () =>
      new Response("Database unavailable", { status: 500 });

    const store = new SupabaseReportStore(
      "https://example.supabase.co",
      "test-secret",
      "reports",
      undefined,
      undefined,
      fetchMock,
    );

    await expect(store.get("some-slug")).rejects.toThrow(
      "Supabase report lookup failed: 500",
    );
  });

  it("picks the store from the environment", () => {
    expect(reportStoreFromEnv({ REPORT_STORE: "memory" }).name).toBe("memory");
    expect(reportStoreFromEnv({}).name).toBe("file");
    expect(
      reportStoreFromEnv({
        REPORT_STORE: "supabase",
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "test-secret",
      }).name,
    ).toBe("supabase");
  });

  it("rejects Supabase configuration when credentials are missing", () => {
    expect(() =>
      reportStoreFromEnv({ REPORT_STORE: "supabase" }),
    ).toThrow(
      "REPORT_STORE=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY",
    );
  });
});
