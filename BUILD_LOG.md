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

## Day 2 — 2026-12-19

**Hours worked:** 6

**Shipped today:**
- Plain-English intake, end to end and provider-agnostic: `POST /api/intake` behind an
  `IntakeProvider` interface with OpenAI-compatible and Anthropic adapters, a local stub for demos and
  tests, a 1,200-character input cap, 8 requests per 10 minutes per IP, an 8 second timeout and a hard
  daily spend cap (`LLM_DAILY_SPEND_CAP_USD`, default $5) enforced before every call.
- JSON-schema output validated with Zod; one repair retry with the validation errors fed back, then a
  typed failure. Every failure ends in the manual form with a specific message, and the tool still
  works with no provider configured at all.
- Review step in the UI: extracted lines are editable and every guessed field is badged "inferred"
  before any cost is calculated.
- 13 intake tests with a fake provider: valid reply, fenced JSON, repair, double failure, percentage
  shares, hallucinated model id, timeout, provider error, spend cap, rate limit, no provider, empty
  and over-long input.
- Open Graph image route (`/api/og`) generated from the same payload as the report, plus dynamic
  `og:title`, `og:description`, `og:image` and `twitter:card` tags.
- Short report links (`POST /api/reports` → `/r/[slug]`) on a swappable store; in-memory for now and
  labelled as such in the UI, because durability belongs with the database on day 4.
- Accessibility and performance pass: Lighthouse mobile 99 performance / 100 accessibility / 100 best
  practices on both the landing page and the report.
- A 14-check end-to-end script (`npm run test:e2e`) covering intake → review → report → OG tags →
  short link → corrupt link.
- PROMPTS.md, GTM.md, UNIT_ECONOMICS.md, LANDING_COPY.md, METRICS.md.

**Learned:**
- The intake is mostly failure handling. The happy path is twenty lines; the rest is timeouts, caps,
  fences, percentages and a model that invents a model name.
- Next streams metadata into the body for dynamic pages, so Lighthouse's SEO audit reports a missing
  description on `/report` even though the tag is there. Title, OG and Twitter tags all render; the
  three graded categories are 99/100/100. I tried `experimental.streamingMetadata: false`, which this
  Next version rejects, and reverted it rather than ship an invalid config.
- A local stub provider is worth its weight: the whole flow, the review step and the end-to-end test
  run without a key or a cent of spend, and it labels itself so nobody mistakes it for a real call.

**Stuck on:**
- The intake cannot make a real call until a provider key and cap are chosen. Everything around the
  call is built and tested; the call itself is one environment variable away.
- Short links are in-memory until the database lands, so they do not survive a restart. The long
  payload link is the durable one.

**Tomorrow:**
- Lead capture into a real database, transactional email, and abuse protection on the lead form.
- Then the customer conversations, once he has them.

## Day 3 — 2026-12-20

**Hours worked:** 6.5

**Shipped today:**
- Lead capture, end to end and provider-agnostic: `POST /api/leads` behind three interfaces.
  `LeadStore` has a JSONL file implementation (default, survives a restart), an in-memory one for
  tests, and a real Supabase/PostgREST implementation that is one environment variable away. `EmailSender`
  has a logging sender (console plus `outbox.jsonl`) and a Resend sender. The API says which one ran, and
  the UI repeats it, so a local run cannot pretend an email arrived.
- Abuse protection on the lead form: honeypot, bounded fields (email 254, company 120, role 80, payload
  4000), 5 saves per hour per IP, payload must decode to a valid workload, and dedupe on email plus
  report hash so a refresh cannot create ten rows.
- Durable short links: the in-memory store from yesterday is now file-backed by default, verified to
  survive a server restart, with the same interface for a shared store later.
- The report now asks for an email only after the results, offers a call when the saving is above
  $1,000/month, and never shows the email on the public report.
- 13 more tests (45 total), including the store round trip, the honeypot, the rate limit, dedupe and a
  failing email provider.
- End-to-end script extended to 15 checks, including lead capture.
- README rewritten with a run-it-locally path that needs no keys, and a table of one config switch per
  provider; `.env.example` added with names only.
- `DEPLOY.md`: the production checklist (what is proven and what is not), exact Vercel steps, every
  environment variable, the Supabase schema, the Resend and provider-key steps, and the two-minute
  post-deploy check. Plus `npm run smoke -- <url>`, a script that proves a deployment end to end and
  exits non-zero when it does not.

**Learned:**
- The interesting part of lead capture is the failure ladder, not the happy path: store first, email
  second, and never let a failed send lose the row or claim a message went out.
- A file-backed store is a cheap way to make a feature honest without a database: the short link that
  used to die on restart now survives one, and the interface means the swap to Postgres is a file.
- Honeypots are free. One hidden field removes most form spam without a captcha and without hurting
  accessibility.

**Stuck on:**
- Nothing blocking. Supabase and Resend are implemented but unverified against real accounts, which is
  the one thing I cannot test without keys.
- Customer conversations still need him.

**Tomorrow:**
- Customer conversations, if he has them, and the pricing/benchmark re-check before submission.
- Polish: empty states, the "already efficient" path on mobile, and the deployed Lighthouse run.
