import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Report storage for short links.
 *
 * The interface is the point: a slug maps to a validated workload payload, and
 * the store behind it is swappable. Two implementations ship:
 *
 * - MemoryReportStore: fast, dies with the process. Used by tests and available
 *   with REPORT_STORE=memory.
 * - FileReportStore: append-only JSONL in DATA_DIR, reloaded on boot, so short
 *   links survive a restart on a single box. This is the default.
 *
 * A multi-instance deployment needs a shared store (Postgres or D1) behind the
 * same interface; that arrives with the lead database.
 */

export interface ReportStore {
  readonly name: string;
  put(payload: string): Promise<string>;
  get(slug: string): Promise<string | null>;
}

const ALPHABET = "abcdefghijkmnopqrstuvwxyz23456789";

function makeSlug(length = 10): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
}

export class MemoryReportStore implements ReportStore {
  readonly name: string = "memory";
  protected entries = new Map<string, { payload: string; createdAt: number }>();

  constructor(
    protected readonly ttlMs = 7 * 24 * 60 * 60 * 1000,
    protected readonly maxEntries = 2000,
    protected readonly now: () => number = () => Date.now(),
  ) {}

  async put(payload: string): Promise<string> {
    this.evictExpired();
    let slug = makeSlug();
    while (this.entries.has(slug)) slug = makeSlug();
    this.entries.set(slug, { payload, createdAt: this.now() });
    if (this.entries.size > this.maxEntries) {
      const oldest = [...this.entries.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt)[0];
      if (oldest) this.entries.delete(oldest[0]);
    }
    return slug;
  }

  async get(slug: string): Promise<string | null> {
    const entry = this.entries.get(slug);
    if (!entry) return null;
    if (this.now() - entry.createdAt > this.ttlMs) {
      this.entries.delete(slug);
      return null;
    }
    return entry.payload;
  }

  private evictExpired(): void {
    const cutoff = this.now() - this.ttlMs;
    for (const [slug, entry] of this.entries) {
      if (entry.createdAt < cutoff) this.entries.delete(slug);
    }
  }
}

export class FileReportStore extends MemoryReportStore {
  readonly name = "file";
  private loaded = false;
  private writable = true;

  constructor(
    private readonly dir = process.env.DATA_DIR ?? ".data",
    ttlMs?: number,
    maxEntries?: number,
    now?: () => number,
  ) {
    super(ttlMs, maxEntries, now);
  }

  private get path(): string {
    return join(this.dir, "reports.jsonl");
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await readFile(this.path, "utf8");
      for (const line of raw.split("\n")) {
        if (!line.trim()) continue;
        try {
          const row = JSON.parse(line) as { slug: string; payload: string; createdAt: number };
          this.entries.set(row.slug, { payload: row.payload, createdAt: row.createdAt });
        } catch {
          // Skip a torn line rather than failing the whole store.
        }
      }
    } catch {
      // No file yet.
    }
  }

  override async put(payload: string): Promise<string> {
    await this.load();
    const slug = await super.put(payload);
    const entry = this.entries.get(slug);
    if (this.writable && entry) {
      try {
        await mkdir(this.dir, { recursive: true });
        await appendFile(this.path, `${JSON.stringify({ slug, ...entry })}\n`, "utf8");
      } catch {
        // Read-only filesystem (some serverless runtimes): keep working in
        // memory for this instance rather than failing the request.
        this.writable = false;
      }
    }
    return slug;
  }

  override async get(slug: string): Promise<string | null> {
    await this.load();
    return super.get(slug);
  }
}

export function reportStoreFromEnv(env: Record<string, string | undefined> = process.env): ReportStore {
  if (env.REPORT_STORE === "memory") return new MemoryReportStore();
  return new FileReportStore(env.DATA_DIR);
}

export const reportStore: ReportStore = reportStoreFromEnv();
