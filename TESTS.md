# Tests

Run everything:

```bash
npm install
npm run test        # 53 unit tests (vitest)
npm run lint
npm run typecheck
npm run build
# with a server running (INTAKE_PROVIDER=stub DATA_DIR=.data npm start)
BASE_URL=http://127.0.0.1:3100 npm run test:e2e
```

53 unit tests across 5 files, plus a 15-check end-to-end script. The cost engine, the intake handler
and the lead handler are pure functions with injected dependencies, so every branch is tested without a
browser, a network call or a key.

## `src/lib/__tests__/engine.test.ts` — 13 tests

### Cost of a line (4)

| Test | What it proves |
| --- | --- |
| prices input and output from the published per-token rates | 1,000 requests × (1,000 in + 500 out) on GPT-6 Luna costs $0.10 + $0.25 = $0.35 |
| applies the batch discount only to the share of traffic that can wait | a fully batchable line halves ($7 → $3.50); a 40% batchable line lands at $5.60, not a blanket 50% off |
| bills the repeated prefix at the cache read rate | on Gemini 4 Carbon a 50% prefix moves $120 to $82 |
| charges Anthropic cache writes once per cache window, so caching can lose money | 100 requests/month with a 2,000-token prefix costs $0.50 in writes against $0.40 uncached |

### Levers do not double count (4)

| Test | What it proves |
| --- | --- |
| sums the per-lever savings to exactly the total saving | for every line, Σ lever savings === current − optimised, to 8 decimal places. This is the no-double-counting test |
| reports a total that is smaller than adding each lever up independently | the naive "measure every lever against today's model and add" total is strictly greater than the engine's |
| measures each lever on the previous step's cost, in a fixed order | the order is downgrade → caching → batch → routing → committed, and committed equals 20% of the post-routing spend |
| never reports negative savings or an optimised cost above today's | a lever that would raise the bill is skipped, not subtracted |

### Model choice (3)

| Test | What it proves |
| --- | --- |
| keeps a frontier requirement on a frontier model | "must stay frontier" is never downgraded to a small model |
| picks the cheapest model that clears a "cheapest that works" bar | the winner is Mistral 5 Nano at $0.105/$0.30, matching the price table |
| skips routing when the quality bar already allows the cheapest models | routing reports zero rather than a fake saving |

### Honesty (2)

| Test | What it proves |
| --- | --- |
| says an efficient workload is efficient instead of inventing savings | a small, already-cheap line returns `alreadyEfficient: true` under the $50 floor |
| aggregates lines and annualises the monthly saving | totals equal the sum of lines; annual = 12 × monthly; lever totals equal the report total |

## `src/lib/__tests__/workload.test.ts` — 6 tests

| Test | What it proves |
| --- | --- |
| accepts a well-formed intake payload | a realistic two-line LLM-shaped payload passes |
| rejects a share outside 0-1 and a negative token count | `prefixShare: 1.4` and `avgInputTokens: -5` both fail |
| rejects a model id that is not in the price table | an invented model id cannot reach the engine |
| rejects an empty workload | zero lines fails |
| round-trips a workload through the URL-safe payload | encode → decode returns an identical workload |
| returns null for a corrupted link instead of throwing | a truncated link renders the friendly page, not a 500 |

## `src/lib/__tests__/intake.test.ts` — 13 tests

The "validating LLM output" tests: the handler runs against a fake provider, so every branch is
covered with no key and no network.

| Test | What it proves |
| --- | --- |
| returns validated workload lines and marks inferred fields | a good reply becomes engine-ready lines plus an `inferred` map |
| accepts JSON wrapped in markdown fences | models fence JSON even when told not to |
| retries once with the validation errors, then succeeds | the repair pass works and is used exactly once |
| falls back when the reply is still invalid after the repair | 422 `invalid`, provider called twice, not in a loop |
| rejects shares expressed as percentages | `prefixShare: 50` is caught instead of multiplying the maths by 100 |
| rejects a model id that is not in the price table | a hallucinated model cannot reach the engine |
| times out instead of hanging when the provider never answers | 504 within the timeout, even for a provider that ignores the abort signal |
| reports a provider error without pretending to have a result | 502 `provider_error` |
| refuses to call the provider once the daily cap is spent | 429 `capped`, provider called zero times |
| records spend after a call and stops at the cap later | the meter is topped up from usage and enforced |
| rate limits one connection without affecting another | 8 per 10 minutes per IP, independent keys |
| says the feature is unavailable when no provider is configured | 503 `no_provider` |
| rejects empty and over-long descriptions before any provider call | 400 for both, zero provider calls |

## `src/lib/__tests__/leads.test.ts` — 12 tests

| Test | What it proves |
| --- | --- |
| stores a valid lead and sends one email with the report link | the happy path writes one row and one message with the absolute report URL |
| rejects a malformed email before touching the store | 400, store untouched |
| rejects a payload that is not a valid report | 400 `bad_report`, no email |
| silently drops a bot that fills the honeypot | 200 with `email: skipped`, nothing stored |
| rate limits one connection to five saves an hour | third request under a limit of 2 gets 429 |
| does not store or resend when the same email saves the same report twice | one row, one email, `duplicate: true` |
| keeps the lead and tells the truth when the email provider fails | 200, `email: skipped`, the row is stored |
| returns 503 when the store itself fails | a broken store is reported, not swallowed |
| persists leads to disk and reads them back in a new instance | `FileLeadStore` survives a restart |
| records a price-alert signup as its own source with its own email | a `price_alerts` post stores the source and sends the alert confirmation, not the report email |
| keeps the two sources apart for the same email and report | one email can save a report and ask for alerts, and the store keeps two rows |
| writes an outbox entry when the email sender only logs | `LogEmailSender` returns `logged` and appends to `outbox.jsonl` |

## `src/lib/__tests__/report-store.test.ts` — 9 tests

| Test | What it proves |
| --- | --- |
| keeps a short link alive across a restart when backed by a file | `FileReportStore` reloads from disk in a new instance |
| expires a memory entry after its TTL | `MemoryReportStore` honours its TTL |
| picks the store from the environment | `REPORT_STORE=memory` overrides the file default |
| saves a report to Supabase and retrieves it by slug | `SupabaseReportStore` writes a row through PostgREST and reads it back |
| returns null when a Supabase report does not exist | an unknown slug is a miss, not an error |
| returns null when a Supabase report has expired | the store's TTL applies to a database row too |
| throws when Supabase rejects a report insert | a refused write never hands back a slug that goes nowhere |
| throws when Supabase rejects a report lookup | a refused read throws instead of rendering an empty report |
| rejects Supabase configuration when credentials are missing | `REPORT_STORE=supabase` without keys fails loudly instead of falling back |

## End-to-end — `scripts/e2e.mjs` (15 checks)

`BASE_URL=http://127.0.0.1:3100 npm run test:e2e`, against a server started with
`INTAKE_PROVIDER=stub`. Checks: landing renders intake and manual form; intake returns a review step;
inferred fields marked; extracted lines land in the form; report headline has a figure; three headline
stats; `og:image` and `twitter:card` present; lead capture saves the report; short link created (201);
short link renders the report; corrupt payload renders the friendly page; no page errors.

## Current results

- `npm run test`: 53 passed.
- `npm run lint`, `npm run typecheck`, `npm run build`: clean.
- Lighthouse mobile on a production build: landing 99 performance / 100 accessibility / 100 best
  practices / 100 SEO; report 99 / 100 / 100, SEO 90 because Next streams metadata into the body for
  dynamic pages. The three categories the brief grades are the first three.
- `npm run test:e2e`: 15 of 15 checks pass.
- Short links verified to survive a server restart; leads verified in `leads.jsonl` and the logged
  email in `outbox.jsonl`.
- Price-alert signup verified on an already-efficient report: the honest banner renders, the alert is
  stored with `source: "price_alerts"`, and the UI says the deployment logs emails instead of sending
  them.
- `docs/demo.mp4` is a real recording of the flow (intake, review, report, email capture), not a mockup.

## Still to come

- A Lighthouse budget check in CI once the deployed URL exists.
- A test that the public report never renders the captured email (the payload never contains it, and
  the lead store is not read by the report page; worth asserting once the durable store lands).
