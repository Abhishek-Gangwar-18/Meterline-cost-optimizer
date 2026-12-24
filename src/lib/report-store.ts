
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Report storage for short links.
 *
 * - MemoryReportStore: temporary storage for tests.
 * - FileReportStore: persistent JSONL storage for local development.
 * - SupabaseReportStore: shared Postgres storage for production.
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
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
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
      const oldest = [...this.entries.entries()].sort(
        (a, b) => a[1].createdAt - b[1].createdAt,
      )[0];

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
          const row = JSON.parse(line) as {
            slug: string;
            payload: string;
            createdAt: number;
          };

          this.entries.set(row.slug, {
            payload: row.payload,
            createdAt: row.createdAt,
          });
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
        await appendFile(
          this.path,
          `${JSON.stringify({ slug, ...entry })}\n`,
          "utf8",
        );
      } catch {
        // Read-only filesystem: retain in-memory behavior for this instance.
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

export class SupabaseReportStore implements ReportStore {
  readonly name = "supabase";

  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly table = "reports",
    private readonly ttlMs = 7 * 24 * 60 * 60 * 1000,
    private readonly now: () => number = () => Date.now(),
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private get endpoint(): string {
    return `${this.url.replace(/\/+$/, "")}/rest/v1/${this.table}`;
  }

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      apikey: this.serviceKey,
      authorization: `Bearer ${this.serviceKey}`,
    };
  }

  async put(payload: string): Promise<string> {
    // Retry slug collisions. The database primary key guarantees uniqueness
    // across different Vercel instances.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const slug = makeSlug();
      const createdAt = new Date(this.now()).toISOString();

      const response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: {
          ...this.headers(),
          prefer: "return=minimal",
        },
        body: JSON.stringify({
          slug,
          payload,
          created_at: createdAt,
        }),
      });

      if (response.ok) return slug;

      // PostgreSQL unique violation: generate another slug and retry.
      if (response.status === 409) continue;

      throw new Error(
        `Supabase report insert failed: ${response.status} ${await response.text()}`,
      );
    }

    throw new Error("Could not generate a unique report slug after 5 attempts");
  }

  async get(slug: string): Promise<string | null> {
    const query = new URLSearchParams({
      select: "payload,created_at",
      slug: `eq.${slug}`,
      limit: "1",
    });

    const response = await this.fetchImpl(`${this.endpoint}?${query.toString()}`, {
      method: "GET",
      headers: this.headers(),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Supabase report lookup failed: ${response.status} ${await response.text()}`,
      );
    }

    const rows = (await response.json()) as Array<{
      payload: string;
      created_at: string;
    }>;

    const row = rows[0];
    if (!row) return null;

    const createdAt = Date.parse(row.created_at);

    if (
      !Number.isFinite(createdAt) ||
      this.now() - createdAt > this.ttlMs
    ) {
      return null;
    }

    return row.payload;
  }
}

export function reportStoreFromEnv(
  env: Record<string, string | undefined> = process.env,
): ReportStore {
  const kind = env.REPORT_STORE ?? "file";

  if (kind === "memory") {
    return new MemoryReportStore();
  }

  if (kind === "supabase") {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error(
        "REPORT_STORE=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY",
      );
    }

    return new SupabaseReportStore(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY,
    );
  }

  if (kind === "file") {
    return new FileReportStore(env.DATA_DIR);
  }

  throw new Error(`Unsupported REPORT_STORE value: ${kind}`);
}

export const reportStore: ReportStore = reportStoreFromEnv();
