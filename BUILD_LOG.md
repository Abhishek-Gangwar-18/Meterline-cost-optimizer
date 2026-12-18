# Build log

One entry per day, in the format the brief asks for. Hours are hours actually worked on the build.

## Day 1 — 2026-12-18

**Hours worked:** 5.5

**Shipped today:**
- Read the brief end to end and turned it into a plan: six MVP features over six days, with the
  entrepreneurial files and the customer conversations on the last two days because they need other
  people's time.
- Next.js 15 (App Router) + TypeScript + Tailwind repo, git initialised, conventional commits,
  `.gitignore` that keeps secrets out.
- Price table for 21 models across six providers (OpenAI, Anthropic, Google, Mistral, DeepSeek,
  Together for open weights). Every row carries the provider's own pricing URL and the date checked
  (2026-12-18). Cache read, cache write, cache storage and batch discount are separate fields, so the
  engine can be honest about which providers actually publish which discount.
- Quality tiers per task type, derived from the Artificial Analysis Intelligence Index with explicit
  thresholds in `tiers.ts`; the reasoning and every score are in `MODEL_TIERS.md`.
- The cost engine: six levers (downgrade, caching, batch, routing, committed capacity, plus overlap
  handling) applied as an ordered pipeline, pure functions, no I/O.
- Manual workload form: multiple lines, every field the brief asks for, `localStorage` persistence, and
  a report URL that carries the validated workload so a report can be shared before the backend exists.
- Results view: headline monthly / annual numbers, per-line current → recommended with a reason, the
  top three model options per line, and a lever contribution chart.
- 19 unit tests, including one that proves the lever savings sum to exactly current − optimised.
- `README.md`, `ARCHITECTURE.md`, `PRICING_SOURCES.md`, `MODEL_TIERS.md`, `TESTS.md`, this log, and CI.

**Learned:**
- Prices are messier than a table suggests. OpenAI now sells cache writes with a TTL, Anthropic's
  cache hit multiplier differs by model (0.025x on Fable/Mythos, 0.05x on Opus/Sonnet 5.5, 0.1x
  elsewhere), Google has implicit caching on Gemini 4 but storage-priced explicit caching on older
  Flash models, DeepSeek's "discount" is an off-peak window rather than a batch API, and Together
  advertises batch discounts without publishing per-model rates. Modelling those as separate fields is
  the difference between a calculator and a plausible-looking guess.
- Caching is not free money. With a 5-minute TTL and a 1.25x write price, a low-volume line pays for
  writes it never reads back. The engine now says "caching only pays above a higher request volume"
  instead of showing a fake saving.
- A provider's flagship is not automatically its best model per dollar: Mistral Large 4 scores 26 on
  the Intelligence Index while Mistral 5 Flash scores 40, and DeepSeek's V4 Pro scores 23 against
  Flash's 41.

**Stuck on:**
- Nothing blocking. Two open decisions for the week: which LLM to use for the plain-English intake
  (needs a key with a hard spend cap) and which backend for lead capture (Supabase or Cloudflare D1 —
  D1 keeps everything in one platform if the app deploys to Cloudflare, Supabase gives a nicer
  dashboard for the write-up).

**Assumptions made (per the brief, recorded rather than asked):**
- Routing split fixed at 35% of traffic to a one-tier-lower model. Reason: it is the share most teams
  can move without touching their hard queries, and the number is a named constant so it can be
  challenged.
- Committed capacity is a flat 20% off the post-lever spend, applied last, and the report says it
  needs a Meterline commitment.
- Baseline is standard list pricing, uncached and non-batch, using OpenAI's Short-context rates and
  DeepSeek's peak rates (both are upper bounds, so savings are not overstated).

**Tomorrow:**
- Build the plain-English intake: server route, JSON-schema prompt, Zod validation, review step with
  inferred fields marked, fallback to the manual form, per-IP rate limit and daily spend cap.
- Write `PROMPTS.md` with the prompt, the schema, and what broke.
