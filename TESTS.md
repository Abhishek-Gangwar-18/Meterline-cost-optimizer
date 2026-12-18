# Tests

Run everything:

```bash
npm install
npm run test        # vitest run
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
```

19 automated tests across 2 files. The cost engine is pure TypeScript with no I/O, so every number
below is asserted directly, not through the UI.

## `src/lib/__tests__/engine.test.ts` — 13 tests

### Cost of a line (4)

| Test | What it proves |
| --- | --- |
| prices input and output from the published per-token rates | 1,000 requests × (1,000 in + 500 out) on GPT-6 Luna costs $0.10 + $0.25 = $0.35, i.e. the arithmetic matches the price table |
| applies the batch discount only to the share of traffic that can wait | a fully batchable line halves ($7 → $3.50); a 40% batchable line lands at $5.60, not at a blanket 50% off |
| bills the repeated prefix at the cache read rate | on Gemini 4 Carbon a 50% prefix moves $120 to $82: $40 fresh input + $2 cache reads + $40 output |
| charges Anthropic cache writes once per cache window, so caching can lose money | 100 requests/month with a 2,000-token prefix costs $0.50 in writes against $0.40 uncached, so the engine must report caching as not worth it at that volume |

### Levers do not double count (4)

| Test | What it proves |
| --- | --- |
| sums the per-lever savings to exactly the total saving | for every line, Σ lever savings === current − optimised (8 decimal places). This is the no-double-counting test: if any lever were measured against the wrong base, the sum would drift |
| reports a total that is smaller than adding each lever up independently | the naive "measure every lever against today's model and add" total is strictly greater than the engine's total, proving the overlap is actually removed |
| measures each lever on the previous step's cost, in a fixed order | the lever list is exactly downgrade → caching → batch → routing → committed, and committed equals 20% of the post-routing spend |
| never reports negative savings or an optimised cost above today's | guards the clamping: a lever that would raise the bill is skipped, not subtracted |

### Model choice (3)

| Test | What it proves |
| --- | --- |
| keeps a frontier requirement on a frontier model | a "must stay frontier" chat line is never downgraded to a small model |
| picks the cheapest model that clears a "cheapest that works" bar | for a 2,000/200-token classification line the winner is Mistral 5 Nano at $0.105/$0.30, matching the price table |
| skips routing when the quality bar already allows the cheapest models | routing reports zero rather than a fake saving when there is nothing lower to route to |

### Honesty (2)

| Test | What it proves |
| --- | --- |
| says an efficient workload is efficient instead of inventing savings | a small, already-cheap line returns `alreadyEfficient: true` under the $50/month floor |
| aggregates lines and annualises the monthly saving | totals equal the sum of lines, annual = 12 × monthly, and the lever totals equal the report total |

## `src/lib/__tests__/workload.test.ts` — 6 tests

### Workload validation (4)

These cover the schema the plain-English intake will have to satisfy, so they are the first two of the
"at least 2 on validating LLM output" tests the brief asks for.

| Test | What it proves |
| --- | --- |
| accepts a well-formed intake payload | a realistic two-line LLM-shaped payload passes |
| rejects a share outside 0-1 and a negative token count | `prefixShare: 1.4` and `avgInputTokens: -5` both fail |
| rejects a model id that is not in the price table | an invented model id cannot reach the engine |
| rejects an empty workload | zero lines fails |

### Share link encoding (2)

| Test | What it proves |
| --- | --- |
| round-trips a workload through the URL-safe payload | encode → decode returns an identical workload, and the payload is URL-safe |
| returns null for a corrupted link instead of throwing | a truncated link renders the "that link did not decode" page instead of a 500 |

## Still to come

- Intake tests against the real route with a mocked LLM (valid JSON, invalid JSON, timeout, spend cap
  hit) — day 3.
- Lead capture tests: validation, rate limit, duplicate email — day 4.
- An end-to-end test of the form → report flow — day 5.
