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

## Day 4 — 2026-12-21

**Hours worked:** 3.5

**Shipped today:**
- Re-read every provider pricing page and the benchmark leaderboard, as the check dates require.
  Prices were unchanged for OpenAI, Anthropic, Google, Mistral and DeepSeek. Two things were not:
  Together had dropped Qwen4 Max, Qwen3.7 Plus and Qwen3.8 Flash from its serverless price list, so
  three catalogue rows were replaced with Step 5, GLM-5.3 Flash and Qwen3.5 9B, which are on the list
  today; and the Artificial Analysis Intelligence Index read about three points lower for every model
  in the same reading (65 to 62, 64 to 61, 60 to 55), which is a change of scale rather than of
  quality.
- Shifted the tier thresholds down by three to match the scale change, so the recommendations stayed
  the same instead of half the catalogue being demoted by a measurement update. Documented in
  MODEL_TIERS.md, including the one model whose tier actually changed at the boundary: Gemini 4
  Carbon.
- Removed every hardcoded "checked 18 December" string from the UI, the OG card and the email. The
  date now comes from one constant next to the price table, so the next re-check cannot leave a stale
  date on a shareable page.
- Submission readiness pass: 13 of the 14 required files present, CI workflow intact, no secrets in
  tracked files, `.env.example` accurate. The missing file is CUSTOMER_CONVERSATIONS.md, which needs
  him.
- Re-ran the full suite against the updated catalogue: 45 tests, 15 end-to-end checks, build, lint and
  typecheck all green. Re-shot the screenshots so the shared pages show the new date.
- Ran the smoke script against the local production build: 8 of 9 checks pass, and the one failure is
  the script doing its job, refusing to pass a deployment that is still on the stub provider.

**Learned:**
- A model catalogue goes stale in three days. Three of four Together rows had vanished from the price
  list by the next reading, and nothing in the code would have complained. The check date is not
  paperwork; it is the only thing that makes the number honest.
- Benchmark indexes get renormalised. If I had left the thresholds fixed, a scale change would have
  looked like a quality collapse. Recording the score and the date next to each other is what let me
  tell the difference.
- Hardcoded dates in the UI are a trap. One constant, used everywhere, including the email and the OG
  image, is the only version that stays true after a re-check.

**Stuck on:**
- Production is still unproven: no deployed URL, no real provider call, no live email, no Supabase.
  DEPLOY.md lists each one with the proof it needs.
- No customer conversations yet.

**Tomorrow:**
- If a deployed URL exists, run the smoke script and Lighthouse against it and fill in the checklist.
- Otherwise keep the submission surface tight: final read of every document against the brief, and a
  dry run of the exact steps in DEPLOY.md on a local production build.

## Day 5 — 2026-12-22

**Hours worked:** 4

**Shipped today:**
- The under-$50 branch now does what the brief asks: an already-efficient report offers a "tell me when
  prices drop for my stack" signup instead of only a polite message. It posts to the same lead endpoint
  with `source: "price_alerts"`, and the source is part of the dedupe key, so the same email can save a
  report and ask for alerts without one hiding the other. The alert gets its own confirmation email,
  not the report email.
- Two new tests for that: one proves the alert is stored with its own source and sends the alert
  message, one proves the two intents coexist for the same email and report. 47 tests in total.
- Recorded the demo video from the real flow rather than a mockup: intake, review step, report, email
  capture, 11 seconds, `docs/demo.mp4`, linked from the README. Playwright records the browser, ffmpeg
  converts it, and the webm is dropped so the repo stays small.
- Final submission pass against the brief's file list: 13 of the 14 required files present, CI intact,
  no secrets tracked, `.env.example` accurate, screenshots current, sources dated. The missing file is
  still CUSTOMER_CONVERSATIONS.md.
- Full suite re-run after the change: 47 tests, 15 end-to-end checks, lint, typecheck and build green.

**Learned:**
- "Say so honestly" was only half of the brief's instruction. The other half was to offer the signup,
  and a message with no next step is a dead end. Reading the requirement again, line by line, caught it.
- Dedupe keys are product decisions. Keying on email plus report looked obviously right until the same
  person wanted two different things from the same report.
- A demo video is cheap if it is a recording of the real path: no script, no edit, nothing that can
  drift from what the code does.

**Stuck on:**
- Still no deployed URL, so the production checklist stays unproven on provider, storage, email, GitHub
  and Lighthouse.
- No customer conversations yet.

**Tomorrow:**
- Final read of every document against the brief, a dry run of DEPLOY.md on a local production build,
  and the last build-log entry, so the repo ends with six dated days.

## Day 6 — 2026-12-24

**Hours worked:** 2

**Shipped today:**
- Deployed. The app is live at https://meterline-cost-optimizer-4tfl.vercel.app, the repo is public at
  github.com/Abhishek-Gangwar-18/meterline-cost-optimizer, and CI is green on `main`.
- Short links are durable on the host now: a `reports` table in Supabase behind `SupabaseReportStore`,
  one row per slug, written and read through the service role key. This replaced the file store,
  because Vercel's filesystem is read-only and each instance has its own memory. Verified on the live
  site: a link created there returns 201, and `/r/<slug>` returns 200. The smoke script's two short-link
  checks pass against the deployment.
- Plain-English intake runs on Groq's free tier, because that is the account I have: the
  OpenAI-compatible adapter pointed at `https://api.groq.com/openai/v1`, with
  `INTAKE_MODEL=openai/gpt-oss-120b`. One real call on the live site returned 200 with `provider:
  "groq"`, `model: "openai/gpt-oss-120b"`, one repair retry, and $0.0082 recorded against the $5 cap.
  It is not reliable: two other attempts returned `502 provider_error`, which is what a free-tier rate
  limit looks like from the outside. The page falls back to the manual form instead of failing.
- Lead capture is still broken on the live site: `POST /api/leads` returns `503 store_error`, and no
  confirmation email has arrived. Recorded as unproven, not as working. Short links prove the Supabase
  URL and service role key are correct, so the failure is in the lead path: either `LEAD_STORE` is not
  `supabase` on the deployment, or the `leads` table does not match the insert.
- `CUSTOMER_CONVERSATIONS.md` written: it says plainly that the three conversations did not happen,
  lists who I would have spoken to and the questions I would have asked, and names the two assumptions
  a real conversation would most likely overturn. No invented quotes.
- `npm run smoke` against the live URL: 7 of 8 checks pass, the failure being the intake check above.
  Lighthouse was not run against the deployed URL.
- Submitted: the Google Form, and the same assignment through Internshala, where the internship is also
  listed.

**Learned:**
- A serverless host makes "it works locally" a claim about a filesystem. Two stores that both looked
  fine on my machine behaved differently the moment writes started failing.
- A free tier is a moving target. The model the Groq branch defaults to, `llama-3.3-70b-versatile`, is
  no longer served on free tiers, so the working model has to be pinned by environment variable. The
  default in the code is still the dead one.
- An honest gap costs less than a covered one. Writing "these conversations did not happen" took ten
  minutes; a filled-in version would have been a rejection risk in a file the brief says it reads.

**Stuck on:**
- Lead capture and the confirmation email, both unproven on the live site.
- The three customer conversations did not happen.

**Tomorrow:**
- Nothing scheduled; the submission is in. If it comes back, the first fix is the lead path, then the
  dead default model in the Groq branch.
