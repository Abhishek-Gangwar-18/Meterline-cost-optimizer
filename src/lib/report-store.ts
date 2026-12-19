/**
 * Report storage for short links.
 *
 * The interface is the point: a slug maps to a validated workload payload, and
 * the store behind it is swappable. Today it is an in-memory map with a TTL,
 * which is honest for a single long-running server and not durable across
 * instances — so the UI labels short links as temporary and the long payload URL
 * stays the canonical share link. When the database lands (lead capture), this
 * file gains a Postgres/D1 implementation and nothing else changes.
 */

export interface ReportStore {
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
  private entries = new Map<string, { payload: string; createdAt: number }>();

  constructor(
    private readonly ttlMs = 7 * 24 * 60 * 60 * 1000,
    private readonly maxEntries = 2000,
    private readonly now: () => number = () => Date.now(),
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

export const reportStore: ReportStore = new MemoryReportStore();
