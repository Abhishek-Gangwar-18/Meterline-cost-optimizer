# Tests

Run everything:

```bash
npm install
npm run test        # 32 unit tests (vitest)
npm run lint
npm run typecheck
npm run build
# with a server running on :3100 (INTAKE_PROVIDER=stub npm start)
BASE_URL=http://127.0.0.1:3100 npm run test:e2e
```

32 unit tests across 3 files, plus a 14-check end-to-end script. The cost engine and the intake
handler are pure functions with injected dependencies, so both are tested directly, without a browser
or a network.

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

### Workload validation (4)

| Test | What it proves |
| --- | --- |
| accepts a well-formed intake payload | a realistic two-line LLM-shaped payload passes |
| rejects a share outside 0-1 and a negative token count | `prefixShare: 1.4` and `avgInputTokens: -5` both fail |
| rejects a model id that is not in the price table | an invented model id cannot reach the engine |
| rejects an empty workload | zero lines fails |

### Share link encoding (2)

| Test | What it proves |
| --- | --- |
| round-trips a workload through the URL-safe payload | encode → decode returns an identical workload |
| returns null for a corrupted link instead of throwing | a truncated link renders the friendly page, not a 500 |

## `src/lib/__tests__/intake.test.ts` — 13 tests

These are the "validating LLM output" tests the brief asks for: the handler is exercised with a fake
provider, so every branch is covered without a key or a network call.

| Test | What it proves |
| --- | --- |
| returns validated workload lines and marks the fields the model guessed | a good reply becomes engine-ready lines plus an `inferred` map |
| accepts JSON wrapped in markdown fences | models fence JSON even when told not to |
| retries once with the validation errors, then succeeds | the repair pass works and is used exactly once |
| falls back when the reply is still invalid after the repair | 422 `invalid`, and the provider was called twice, not in a loop |
| rejects a schema-valid object that breaks the rules, e.g. shares as percentages | `prefixShare: 50` is caught rather than multiplying the maths by 100 |
| rejects a model id that is not in the price table | a hallucinated model cannot reach the engine |
| times out instead of hanging when the provider never answers | 504 within the timeout, even for a provider that ignores the abort signal |
| reports a provider error without pretending to have a result | 502 `provider_error` |
| refuses to call the provider once the daily cap is spent | 429 `capped`, provider called zero times |
| records spend after a call and stops at the cap on a later request | the meter is topped up from usage and enforced |
| rate limits one connection without affecting another | 8 per 10 minutes per IP, independent keys |
| says the feature is unavailable when no provider is configured | 503 `no_provider` |
| rejects an empty description and an over-long one before any provider call | 400 for both, zero provider calls |

## End-to-end — `scripts/e2e.mjs` (14 checks)

Run against a live server: `BASE_URL=http://127.0.0.1:3100 npm run test:e2e`. Needs
`INTAKE_PROVIDER=stub` for the intake half.

Checks: landing page renders intake and manual form; intake returns a review step; inferred fields are
marked; extracted lines land in the form; report headline contains a figure; three headline stats;
`og:image` and `twitter:card` present; short link created (201); short link renders the report; a
corrupt payload renders the friendly page; no page errors.

## Still to come

- Lead capture tests: validation, rate limit, duplicate email, public report strips email (day 4).
- A Lighthouse budget check in CI once the deployed URL exists (day 5).

## Current results

- `npm run test`: 32 passed.
- `npm run lint`, `npm run typecheck`, `npm run build`: clean.
- Lighthouse mobile (local production build): home 99 performance / 100 accessibility / 100 best
  practices; report 99 / 100 / 100. SEO is 100 on static pages and 90 on the dynamic report page,
  because Next streams metadata into the body for dynamic pages. Performance, accessibility and best
  practices are the three the brief grades.
- `npm run test:e2e`: all 14 checks pass.
