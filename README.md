# Meterline — LLM Cost Optimizer

A free web app that takes an LLM workload in plain numbers (or, from day 3, in plain English),
prices it against current models from six providers, and shows what the same work would cost with
a cheaper model, prompt caching, batch pricing, routing and committed capacity — with every dollar
traced to a published price. It is built for engineers and founders who picked a model at launch and
never revisited it, and it doubles as a lead-generation asset for Meterline's committed-capacity
business.

**Live Demo:** [meterline-cost-optimizer-4tfl.vercel.app](https://meterline-cost-optimizer-4tfl.vercel.app)

**Demo Video:** [docs/demo.mp4](docs/demo.mp4) — 11 seconds, intake to report to email capture.

## Screenshots

| Workload form | Report |
| --- | --- |
| ![Workload form](screenshots/01-form.png) | ![Cost report](screenshots/03-report.png) |

| Intake review step | Lead capture on the report |
| --- | --- |
| ![Intake review](screenshots/06-intake-review.png) | ![Lead capture](screenshots/07-lead-capture.png) |

| Pricing sources page | Link preview (generated) |
| --- | --- |
| ![Pricing sources](screenshots/05-pricing.png) | ![OG card](screenshots/06-og.png) |

| Already-efficient state, with the price-drop alert |
| --- |
| ![Already efficient](screenshots/08-efficient.png) |

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm run test       # 53 unit tests (engine, workload, intake, leads, stores)
npm run test:e2e   # 15-check end-to-end script, needs a server on :3100
npm run lint
npm run typecheck
npm run build && npm start
```

### Run it locally with no keys

```bash
npm install
INTAKE_PROVIDER=stub npm run dev      # stub = no model call, no cost, labelled in the UI
```

That gives you the whole product: manual form, plain-English intake with review and fallback, the
report, the OG card, lead capture, and a short link that survives a restart. Leads are appended to
`.data/leads.jsonl`, emails to `.data/outbox.jsonl`, short links to `.data/reports.jsonl`. Nothing
leaves the machine, and the API reports `"email": "logged"` rather than pretending a message was sent.

### Configuration, one switch per provider

| Concern | Default | Production switch |
| --- | --- | --- |
| Lead store | `file` (JSONL in `DATA_DIR`) | `LEAD_STORE=supabase` + `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` |
| Email | `log` (writes `outbox.jsonl`) | `RESEND_API_KEY` + `EMAIL_FROM` |
| Short links | `file` (JSONL in `DATA_DIR`) | `REPORT_STORE=supabase` plus the same `SUPABASE_*` keys: a row per slug in the `reports` table. This is what the live site uses |
| Intake model | `stub` when nothing is set | `INTAKE_PROVIDER=groq` + `GROQ_API_KEY` + `INTAKE_MODEL=openai/gpt-oss-120b` (what the live site uses), or OpenAI / Anthropic |

Supabase table for the lead store:

```sql
create table leads (
  id uuid primary key,
  email text not null,
  company text,
  role text,
  spend_band text,
  wants_call boolean default false,
  source text default 'report',
  payload_hash text not null,
  monthly_saving numeric,
  annual_saving numeric,
  created_at timestamptz default now()
);
create index leads_email_hash_idx on leads (email, payload_hash, source);
```

Supabase table for short links:

```sql
create table reports (
  slug text primary key,
  payload text not null,
  created_at timestamptz default now()
);
alter table reports enable row level security;
-- No policies: only the service role key can read or write, and it stays on the server.
```

Environment variables (all server-side, none needed to run the manual form):

| Variable | Default | What it does |
| --- | --- | --- |
| `INTAKE_PROVIDER` | auto | `openai`, `anthropic`, `groq` or `stub`. `stub` makes no network call and labels itself in the UI. `groq` is not auto-detected and has to be named |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` | — | OpenAI or any OpenAI-compatible endpoint |
| `ANTHROPIC_API_KEY` | — | Anthropic messages API |
| `GROQ_API_KEY` | — | Groq's OpenAI-compatible endpoint. Needs `INTAKE_PROVIDER=groq` |
| `INTAKE_MODEL` | per provider: `gpt-4o-mini`, `claude-haiku-5.5`, `llama-3.3-70b-versatile` | Model used for extraction. On Groq, set it: the default is a model free tiers no longer serve |
| `LLM_DAILY_SPEND_CAP_USD` | `5` | Hard ceiling on intake spend per UTC day |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Absolute origin used for OG image URLs and email links |
| `LEAD_STORE` | `file` | `file`, `memory` or `supabase` |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | — | PostgREST access for the lead store and for short links |
| `RESEND_API_KEY` / `EMAIL_FROM` | — | Real transactional email |
| `REPORT_STORE` | `file` | `file`, `memory` or `supabase` |
| `DATA_DIR` | `.data` | Where the JSONL files live |

With no key configured the intake returns a typed "not configured" result and the manual form keeps
working. Nothing secret is committed and nothing secret reaches the browser bundle.

## How it works today

1. The form collects one or more workload lines: model, requests per month, average input and output
   tokens, task type, quality requirement, share of repeated prefix, share of traffic that can wait
   24 hours. State persists in `localStorage`, so a reload never loses the form.
2. Optionally, the same form is filled from a sentence: `/api/intake` calls a model through a
   provider interface, validates the reply against the Zod schema, retries once with the validation
   errors, and shows the result for review with guessed fields badged. Any failure falls back to the
   manual form with a specific message.
3. On submit the workload is validated with Zod and encoded into the report URL.
4. After the results, an optional email capture stores the lead (file or Supabase), sends the link
   (Resend, or a logged outbox locally) and offers a call when the saving is large enough.
5. The report page decodes it, runs the deterministic cost engine, and renders headline numbers,
   a per-line breakdown, the top three model options per line, and a chart of what each lever
   contributes. Its metadata points at a generated OG image that shows the saving.

## Decisions

Five trade-offs made on day 1, and why. (More will be added as the week goes on.)

1. **The workload travels inside the URL instead of a database row.** A base64url payload of the
   validated workload means a report is shareable and re-runnable before any backend exists, and the
   report page can be stateless. It costs URL length on very large workloads and it means the public
   version of a report needs the lead-capture step (day 4) before email and company name are
   stripped — which is why the payload has never contained them.
2. **Next.js App Router with TypeScript, no chart library.** The report is a server component that
   renders real HTML, so the numbers are in the first response and the page is readable without
   JavaScript. The lever chart is a few divs with widths, which is faster, accessible, and one less
   dependency than a charting library on a page that has to hit Lighthouse 85 on mobile.
3. **A single public benchmark index drives quality tiers, per task type.** Every model is placed by
   its Artificial Analysis Intelligence Index with task-specific thresholds (MODEL_TIERS.md), instead
   of hand-written opinions per model per task. One number, one source, visible thresholds — and the
   places where judgment was needed are listed rather than hidden.
4. **Levers are computed as a pipeline, not as independent percentages.** Each lever is priced on the
   previous lever's output, so the savings add up to exactly `current − optimised` (a test asserts
   this). Adding four independent percentages would have been simpler to write and wrong.
5. **The intake is an interface, not an import.** `IntakeProvider` has an OpenAI-compatible adapter,
   an Anthropic adapter and a local stub, so the flow is testable and demoable with no key, and
   switching vendor is an environment variable rather than a refactor. The stub labels itself in the
   UI so nobody mistakes it for a real call.
6. **Missing prices are `null`, not estimates.** Where a provider publishes no batch rate for a model
   (Together) the engine assumes no discount and says so on the page, rather than inventing a
   plausible number. The same rule applies to cache writes: OpenAI and Anthropic charge them, and the
   engine models the rewrite per cache window, which is why it will sometimes tell you caching is not
   worth it.

## Repository layout

```
src/lib/models.ts       price table, one row per model, with source URL and check date
src/lib/tiers.ts        benchmark index -> quality tier, per task type
src/lib/engine.ts       the cost engine: six levers, ordered, no double counting
src/lib/workload.ts     Zod schema, share-link encoding, defaults
src/app/page.tsx        landing + workload form
src/app/report/page.tsx report route (decodes the payload, runs the engine)
src/app/pricing/page.tsx every price and its source, generated from the price table
src/components/         form, results view, lever chart, copy-link button
src/lib/__tests__/      engine and validation tests
```

## Deploying

`DEPLOY.md` has the production checklist, the exact Vercel steps, every environment variable, the
Supabase schema and the post-deploy smoke check (`npm run smoke -- https://your-domain`). The checklist
marks which claims are proven and which still need a real provider, a real database and a real inbox.

## Sources

Prices: each provider's own pricing page, checked 21 December 2026 — see
[PRICING_SOURCES.md](PRICING_SOURCES.md) and `/pricing`. Quality: Artificial Analysis Intelligence
Index, read the same day — see [MODEL_TIERS.md](MODEL_TIERS.md).
