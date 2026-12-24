# Architecture

## System

```mermaid
flowchart LR
  subgraph Browser
    A[Workload form<br/>localStorage persistence] -->|validate + encode| B[Report URL<br/>/report?d=base64url]
    C[Plain-English intake<br/>day 3] -->|JSON + Zod review step| A
  end
  B --> D[Next.js server component]
  D --> E[Cost engine<br/>pure TypeScript]
  F[(Price table<br/>models.ts)] --> E
  G[(Tier table<br/>tiers.ts)] --> E
  E --> H[Report view<br/>headline, per-line, chart]
  H --> I[Lead capture + email<br/>day 4]
  H --> J[OG image + short URL<br/>day 5]
```

## Data flow, plain English to final report

1. **Input.** Either the manual form (one object per workload line) or, from day 3, a sentence the
   user types. The intake route sends that sentence to an LLM with a JSON schema, validates the reply
   with the same Zod schema the form uses, and shows the extracted fields for review with inferred
   values marked. If the call fails, times out, returns invalid JSON, or the daily spend cap is hit,
   the UI falls back to the manual form with a visible message.
2. **Validation.** `workloadSchema` (Zod) is the single contract for both paths: model ids must exist
   in the price table, shares must be 0-1, token counts and request volumes are bounded.
3. **Encoding.** The validated workload is JSON, UTF-8 encoded, base64url encoded into the report URL.
   No server state, no cookie, nothing to leak.
4. **Pricing.** The engine walks each line: baseline cost at list prices, then the levers in order.
5. **Aggregation.** Line results roll up to monthly and annual totals, and lever totals across lines.
6. **Render.** Server-rendered HTML with real numbers; the only client JavaScript on the report page
   is the copy-link button.

## The cost engine

Six levers, applied in this order, each priced on the previous step's output:

| # | Lever | What it changes | Why here |
| --- | --- | --- | --- |
| 1 | Model downgrade | Swaps to the cheapest model that still clears the line's quality tier | Every later lever prices against a model, so the model must be settled first |
| 2 | Prompt caching | Bills the repeated prefix at the cache read rate, adds cache writes and storage | Cache prices belong to the model chosen in step 1 |
| 3 | Batch pricing | Applies the provider's batch (or off-peak) discount to the share of traffic that can wait | It discounts the post-cache cost, so it cannot be added as a flat percentage |
| 4 | Routing | Splits traffic: 35% to a one-tier-lower model, 65% stays | Both halves are already cache- and batch-priced |
| 5 | Committed capacity | Flat 20% off what is left | Meterline's discount applies to the final bill, not to list prices |
| 6 | (overlap) | Nothing — the order *is* the overlap handling | Savings sum to exactly `current − optimised`, asserted by a test |

Caching is the lever with the most hidden arithmetic:

- The repeated prefix is billed at the model's cache read price; the rest of the input stays at the
  input price.
- Providers that charge for cache **writes** (OpenAI at 1.25x input for a 30-minute cache, Anthropic
  at 1.25x for a 5-minute cache) must rewrite a prefix whenever its window expires. The engine caps
  writes at the number of cache windows in a month (1,440 for 30 minutes, 8,640 for 5 minutes), so a
  low-volume line gets almost no reads and caching is correctly reported as not worth it.
- Providers with implicit caching and no write fee (Google, Mistral, DeepSeek, Together) are modelled
  as reads only, plus storage where the provider charges it (Gemini explicit cache: $1 per 1M tokens
  per hour).

## Stack choice

- **Next.js 15 (App Router) + TypeScript.** The report needs to be server-rendered for shareability,
  the OG image and Lighthouse; the form needs a little client state. One framework covers both, and
  route handlers give the server-only LLM and lead-capture endpoints a natural home.
- **Tailwind, no component library.** The design is small and specific; a component library would add
  bundle weight and fight the layout on a page that has to score 85+ for mobile performance.
- **Zod.** One schema validates the form, the share link and (day 3) the LLM's JSON.
- **Vitest.** Fast, no browser needed for pure functions; the engine is deliberately pure so it can be
  tested without rendering anything.

## Keeping LLM cost and latency bounded (day 3 design)

- One server route, no client-side key, structured output only.
- Input cap (~1,000 characters) before the call; `max_tokens` set close to the schema's real size.
- Per-IP rate limit (token bucket) plus a hard daily spend cap in USD, checked before every call and
  incremented from the response's usage numbers. When the cap is hit the route returns a typed
  `fallback` result and the UI says so — the tool keeps working with the AI off.
- Timeout around 8 seconds, then fall back. The manual form is always available, so latency never
  blocks a report.

## What changes at 10,000 reports a day

- Reports move from URL payloads to a row: `reports(id, payload_json, created_at)`, with the short id
  in the URL, so links stay short and can be re-run when prices change. The URL payload stays as a
  fallback for links generated before the change.
- The engine becomes a cached pure function keyed by a hash of the workload plus the price-table
  version, so identical workloads cost one computation.
- Price tables move out of the bundle into a versioned JSON loaded per request, so a price change
  ships without a deploy.
- Lead capture gets a queue in front of the email provider, and the OG image route gets an edge cache
  keyed by report id.
- Rate limiting moves from in-memory to a shared store (Upstash/Redis or D1) because serverless
  instances do not share memory.

## Plain-English intake (day 2)

```mermaid
flowchart LR
  A[Textarea, 1,200 char cap] --> B[POST /api/intake]
  B --> C{rate limit<br/>8 / 10 min / IP}
  C -->|over| R1[429, manual form stays]
  C --> D{daily spend cap}
  D -->|spent| R2[429, manual form stays]
  D --> E[Provider adapter<br/>OpenAI-compatible | Anthropic | stub]
  E -->|8s timeout| R3[504, manual form stays]
  E --> F[Zod validation]
  F -->|invalid| G[one repair retry]
  G -->|still invalid| R4[422, manual form stays]
  F -->|valid| H[Review step:<br/>editable lines, inferred fields badged]
  H --> I[Engine]
```

The provider is an interface, not an import: `openAICompatibleProvider`, `anthropicProvider` and a
`stubProvider` that makes no network call. The route only ever sees `IntakeProvider`, so switching
vendors is an environment variable, and the whole flow is testable without a key.

Cost control is layered: input cap → rate limit → daily spend meter → timeout → one repair call
maximum. The meter is topped up from each response's usage numbers using the same price table the
report uses, so "cost per call" and "cost in the report" are the same arithmetic.

## Link previews and short links (day 2)

- `/api/og?d=...` renders a 1200×630 card from the same payload as the report: annual saving in the
  biggest type, the monthly comparison underneath, and the price check date. The report page's
  `generateMetadata` points `og:image` and `twitter:image` at it, with `summary_large_image`.
- `POST /api/reports` validates the payload and returns a slug; `/r/[slug]` renders the same report
  view. The store is an interface (`ReportStore`): memory for tests, JSONL in `DATA_DIR` locally, and a
  `reports` row in Supabase in production, which is what the live site uses because a serverless
  filesystem is read-only and each instance has its own memory. The long payload URL stays canonical
  either way.
- Metadata caveat: Next streams metadata into the body for dynamic pages, so a scraper that only reads
  `<head>` sees the static segment description and not the dynamic one. OG and Twitter tags are in the
  document and unfurl correctly in the clients we can test locally.

## Accessibility and performance

Measured with Lighthouse mobile against a production build: 99 performance, 100 accessibility, 100
best practices on both the landing page and the report. The lever chart is plain elements with widths
and a text label per bar, so it reads without colour or JavaScript; every input has a real label; the
intake and share actions announce their state with `aria-live`; the only client JavaScript on the
report page is the copy and short-link buttons.

## Lead capture and storage (day 3)

```mermaid
flowchart LR
  A[Lead form on the report] --> B[POST /api/leads]
  B --> C{honeypot filled?}
  C -->|yes| Z[200, nothing stored]
  C --> D{Zod validation<br/>email, lengths, spend band}
  D -->|invalid| E[400]
  D --> F{5 per hour per IP}
  F -->|over| G[429]
  F --> H{payload decodes?}
  H -->|no| I[400]
  H --> J[engine: savings for the email]
  J --> K{seen before?}
  K -->|yes| L[200 duplicate, no second email]
  K -->|no| M[LeadStore.save]
  M --> N[EmailSender.send]
  N --> O[200 with email: sent | logged | skipped]
```

Three interfaces keep the vendor decision out of the product:

- `LeadStore`: `FileLeadStore` (JSONL in `DATA_DIR`, survives a restart on one box),
  `MemoryLeadStore` (tests), `SupabaseLeadStore` (PostgREST insert with the service role key). The
  Supabase implementation is real code, not a stub: it checks for a duplicate by email plus payload
  hash and inserts with `Prefer: return=minimal`.
- `EmailSender`: `LogEmailSender` (console plus `outbox.jsonl`, returns `logged`),
  `ResendEmailSender` (returns `sent`). The API response carries which one ran, and the UI repeats it,
  so a local deployment cannot claim an email arrived.
- `ReportStore`: `FileReportStore` (default locally, durable across restarts on one box),
  `MemoryReportStore` (tests) and `SupabaseReportStore` (one row per slug in Postgres, what the
  deployment runs). The interface is why that last swap was an hour's work instead of a rewrite.

The same endpoint carries the price-drop signup that the brief asks for when a report finds under $50
of savings. It posts with `source: "price_alerts"`, which is part of the dedupe key, so the same email
can save a report and ask for alerts without one hiding the other, and the email it sends is the alert
confirmation rather than the report.

Abuse protection on this endpoint, in the order it is applied: honeypot (silent drop), Zod bounds on
every field (email ≤254, company ≤120, role ≤80, payload ≤4000), 5 saves per hour per IP, payload must
decode to a valid workload, and dedupe on email plus report hash so a refresh cannot create ten rows.
A failed email never loses the lead: the row is stored first, and the response says the email did not
go out.

## What a real deployment still needs

1. `NEXT_PUBLIC_SITE_URL` set, or OG image URLs and email links point at localhost. Done on the live site.
2. A working lead path: the `leads` table matching the insert, or `LEAD_STORE` set to `supabase`. The
   deployed endpoint returns `503 store_error` today.
3. `RESEND_API_KEY` and a verified `EMAIL_FROM`, which the live site does not have yet: no confirmation
   email has been delivered.
4. Intake headroom. The free Groq tier rate-limits often enough that the live site answers
   `502 provider_error` on some calls and falls back to the manual form.
