import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FileReportStore, MemoryReportStore, reportStoreFromEnv } from "../report-store";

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

  it("picks the store from the environment", () => {
    expect(reportStoreFromEnv({ REPORT_STORE: "memory" }).name).toBe("memory");
    expect(reportStoreFromEnv({}).name).toBe("file");
  });
});
