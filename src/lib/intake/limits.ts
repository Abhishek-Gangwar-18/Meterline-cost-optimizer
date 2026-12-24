/**
 * Abuse and cost protection for the LLM endpoint.
 *
 * Both are in-memory, which is correct for a single long-running server and a
 * known limitation on serverless: each instance keeps its own counters, so the
 * effective limit is per instance. Day 4 moves these to a shared store when the
 * database lands. The interface is deliberately tiny so that swap is a one-file
 * change.
 */

export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  check(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = this.now();
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((at) => at > cutoff);

    if (recent.length >= this.limit) {
      const oldest = recent[0] ?? now;
      this.hits.set(key, recent);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000)),
      };
    }

    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/**
 * A hard daily ceiling in USD. Checked before every provider call and topped up
 * from the response's usage numbers, so the ceiling holds even when a caller
 * ignores the rate limit. When it is hit the endpoint stops calling the provider
 * and tells the user to use the manual form; the tool never stops working.
 */
export class DailySpendMeter {
  private day = "";
  private spentUsd = 0;

  constructor(
    private readonly capUsd: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  private rollover(): void {
    const day = new Date(this.now()).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.spentUsd = 0;
    }
  }

  canSpend(): boolean {
    this.rollover();
    return this.spentUsd < this.capUsd;
  }

  record(usd: number): void {
    this.rollover();
    this.spentUsd += Math.max(0, usd);
  }

  snapshot(): { day: string; spentUsd: number; capUsd: number } {
    this.rollover();
    return { day: this.day, spentUsd: this.spentUsd, capUsd: this.capUsd };
  }
}

export const INTAKE_RATE_LIMIT = { requests: 8, windowMs: 10 * 60 * 1000 };
export const INTAKE_MAX_INPUT_CHARS = 1200;
export const INTAKE_TIMEOUT_MS = 8000;
export const DEFAULT_DAILY_CAP_USD = 5;
