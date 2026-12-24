import { mkdir, appendFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Lead } from "./schema";

/**
 * Lead storage behind an interface.
 *
 * - MemoryLeadStore: tests and demos.
 * - FileLeadStore: the default when nothing is configured. Append-only JSONL in
 *   DATA_DIR, so leads survive a restart on a single box. Not shared across
 *   instances, which is why Supabase exists.
 * - SupabaseLeadStore: PostgREST insert with the service role key. The table
 *   definition is in the README. Turning it on is two environment variables.
 *
 * Swapping them is a config change; nothing above this file knows which is in
 * use.
 */

export interface LeadStore {
  readonly name: string;
  /** True when this email already saved this exact report for this intent. */
  has(email: string, payloadHash: string, source: string): Promise<boolean>;
  save(lead: Lead): Promise<void>;
  count(): Promise<number>;
}

export class MemoryLeadStore implements LeadStore {
  readonly name = "memory";
  private leads: Lead[] = [];

  async has(email: string, payloadHash: string, source: string): Promise<boolean> {
    return this.leads.some(
      (lead) => lead.email === email && lead.payloadHash === payloadHash && lead.source === source,
    );
  }

  async save(lead: Lead): Promise<void> {
    this.leads.push(lead);
  }

  async count(): Promise<number> {
    return this.leads.length;
  }
}

export class FileLeadStore implements LeadStore {
  readonly name = "file";
  private index: Set<string> | null = null;
  private total = 0;

  constructor(private readonly dir = process.env.DATA_DIR ?? ".data") {}

  private get path(): string {
    return join(this.dir, "leads.jsonl");
  }

  private async load(): Promise<void> {
    if (this.index) return;
    this.index = new Set();
    try {
      const raw = await readFile(this.path, "utf8");
      for (const line of raw.split("\n")) {
        if (!line.trim()) continue;
        try {
          const lead = JSON.parse(line) as Lead;
          this.index.add(`${lead.email}|${lead.payloadHash}|${lead.source ?? "report"}`);
          this.total += 1;
        } catch {
          // A torn line from a crash mid-write is skipped, not fatal.
        }
      }
    } catch {
      // No file yet: first lead.
    }
  }

  async has(email: string, payloadHash: string, source: string): Promise<boolean> {
    await this.load();
    return this.index?.has(`${email}|${payloadHash}|${source}`) ?? false;
  }

  async save(lead: Lead): Promise<void> {
    await this.load();
    await mkdir(this.dir, { recursive: true });
    await appendFile(this.path, `${JSON.stringify(lead)}\n`, "utf8");
    this.index?.add(`${lead.email}|${lead.payloadHash}|${lead.source}`);
    this.total += 1;
  }

  async count(): Promise<number> {
    await this.load();
    return this.total;
  }
}

export class SupabaseLeadStore implements LeadStore {
  readonly name = "supabase";
  private seen = new Set<string>();

  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly table = "leads",
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      apikey: this.serviceKey,
      authorization: `Bearer ${this.serviceKey}`,
      prefer: "return=minimal",
    };
  }

  async has(email: string, payloadHash: string, source: string): Promise<boolean> {
    const key = `${email}|${payloadHash}|${source}`;
    if (this.seen.has(key)) return true;
    const query = `${this.url.replace(/\/$/, "")}/rest/v1/${this.table}?email=eq.${encodeURIComponent(
      email,
    )}&payload_hash=eq.${payloadHash}&source=eq.${source}&select=id&limit=1`;
    const response = await this.fetchImpl(query, { headers: this.headers() });
    if (!response.ok) return false;
    const rows = (await response.json()) as unknown[];
    if (Array.isArray(rows) && rows.length > 0) {
      this.seen.add(key);
      return true;
    }
    return false;
  }

  async save(lead: Lead): Promise<void> {
    const response = await this.fetchImpl(`${this.url.replace(/\/$/, "")}/rest/v1/${this.table}`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({
        id: lead.id,
        email: lead.email,
        company: lead.company,
        role: lead.role,
        spend_band: lead.spendBand,
        wants_call: lead.wantsCall,
        source: lead.source,
        payload_hash: lead.payloadHash,
        monthly_saving: lead.monthlySaving,
        annual_saving: lead.annualSaving,
        created_at: lead.createdAt,
      }),
    });
    if (!response.ok) {
      throw new Error(`supabase insert failed: ${response.status}`);
    }
    this.seen.add(`${lead.email}|${lead.payloadHash}|${lead.source}`);
  }

  async count(): Promise<number> {
    return this.seen.size;
  }
}

export function leadStoreFromEnv(env: Record<string, string | undefined> = process.env): LeadStore {
  const kind = env.LEAD_STORE ?? (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "file");
  if (kind === "supabase") {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return new FileLeadStore(env.DATA_DIR);
    return new SupabaseLeadStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  if (kind === "memory") return new MemoryLeadStore();
  return new FileLeadStore(env.DATA_DIR);
}
