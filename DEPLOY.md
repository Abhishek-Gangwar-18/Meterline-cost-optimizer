# Deploy and production checklist

The build is **unverified in production** until every line below is proven. Local tests, a local
production build and a local restart prove the code; they do not prove a host, a provider or an inbox.

## Checklist

| # | What must be true | How it is proven | Status |
| --- | --- | --- | --- |
| 1 | Builds and runs with no keys | `npm install && INTAKE_PROVIDER=stub npm run dev`, then a full report | **Proven** (18–20 Dec, local) |
| 2 | Unit, integration and end-to-end suites pass | `npm run test` (53), `npm run test:e2e` (15), lint, typecheck, build; CI green on `main` | **Proven** (local and CI) |
| 3 | Lighthouse mobile meets the brief | Local production build: 99 performance / 100 accessibility / 100 best practices | **Proven locally**, not on the deployed URL |
| 4 | A real provider call works inside the cap | One intake call on the live site through Groq's free tier | **Partly proven** (24 Dec): one call returned 200 with `provider: "groq"` and `model: "openai/gpt-oss-120b"`; two others returned 502, consistent with free-tier rate limits |
| 5 | Durable lead storage on the host | `LEAD_STORE=supabase`, submit a lead, query the row | **Failing** (24 Dec): `POST /api/leads` returns `503 store_error`, and no confirmation email arrived |
| 6 | Live email delivery | Submit a lead, receive it, check the Resend log | **Unproven**: no email has been delivered |
| 7 | Short links survive on the host | Create a short link, open it, redeploy, open it again | **Proven** for create and fetch on the live site (201 then 200; the smoke script's two checks pass). A redeploy after creating one was not run |
| 8 | GitHub repo with green CI | Push, confirm the workflow passes on `main` | **Proven**: public repo, CI green |
| 9 | Deployed URL reachable | Open it cold, run `npm run smoke -- https://…` | **Proven** (24 Dec): smoke passes 7 of 8, the failure being the intake check in line 4 |
| 10 | Lighthouse on the deployed URL | Run Lighthouse against the live URL, mobile preset | **Unproven** |
| 11 | Three real customer conversations | Notes in `CUSTOMER_CONVERSATIONS.md` | **Not done**: the file says so plainly |

Lines 5 and 6 are live failures, not gaps in testing. Do not describe lead capture or email as working
until they are green.

## Deploy to Vercel

1. Push the repo to GitHub (he owns this step).
2. In Vercel: **Add New → Project → Import** the repo. Framework preset: **Next.js**. Build command
   `npm run build`, output default, Node 22. Do not set a custom output directory.
3. Set the environment variables below for **Production** (and Preview if wanted), then deploy.
4. Open the deployment URL. It should render the landing page with no configuration at all, because the
   manual form and the report need nothing.

### Environment variables

| Variable | Required on Vercel | Value |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Yes | `https://meterline-cost-optimizer-4tfl.vercel.app` (no trailing slash). OG image URLs and email links use it |
| `LEAD_STORE` | Yes | `supabase` |
| `REPORT_STORE` | Yes | `supabase`. The file store cannot write on Vercel, and per-instance memory makes a link that dies on the next request |
| `SUPABASE_URL` | Yes | `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | service role key, server-side only, never `NEXT_PUBLIC_` |
| `RESEND_API_KEY` | Yes for email | `re_...` |
| `EMAIL_FROM` | Yes for email | `Meterline <reports@yourdomain>` (domain must be verified in Resend) |
| `INTAKE_PROVIDER` | Yes | `groq` on the live site. `openai` and `anthropic` also work. `groq` is not auto-detected and has to be named |
| `GROQ_API_KEY` | Yes for Groq | key from console.groq.com |
| `INTAKE_MODEL` | Yes on Groq | `openai/gpt-oss-120b`. The Groq default in the code, `llama-3.3-70b-versatile`, is no longer served on free tiers |
| `OPENAI_API_KEY` | No | only if `INTAKE_PROVIDER=openai`, with a $5/day budget limit set in the OpenAI dashboard |
| `LLM_DAILY_SPEND_CAP_USD` | Yes | `5` |

**Why Supabase is required on Vercel:** the serverless filesystem is read-only apart from `/tmp`, and
`/tmp` is not shared between instances. The file lead store cannot write there, so lead capture returns
`503 store_error` rather than pretending to save. That is deliberate: losing leads quietly is worse than
failing loudly. Same reason short links need a shared store to survive a redeploy.

### Supabase

Run in the SQL editor:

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
alter table leads enable row level security;
-- No policies: only the service role key can read or write, and it stays on the server.
```

Verification: submit a lead on the deployed report, then in Supabase run
`select email, monthly_saving, created_at from leads order by created_at desc limit 1;` and confirm the
row. Then redeploy and confirm the row is still there (that is the point of the exercise).

Short links need a second table in the same project:

```sql
create table reports (
  slug text primary key,
  payload text not null,
  created_at timestamptz default now()
);
alter table reports enable row level security;
-- No policies: only the service role key can read or write, and it stays on the server.
```

### Resend

1. Create an API key, verify the sending domain, set `RESEND_API_KEY` and `EMAIL_FROM`.
2. Submit a lead on the deployed report with an address you can read.
3. Check the message arrived **and** check Resend's log for the send. A 200 from our API with
   `"email": "sent"` means Resend accepted it, not that it was delivered; the log is the proof.

### Provider key and cap

The live site runs the intake on Groq's free tier, because that is the account available.

1. Create a key at console.groq.com and set `INTAKE_PROVIDER=groq`, `GROQ_API_KEY`,
   `INTAKE_MODEL=openai/gpt-oss-120b`, `LLM_DAILY_SPEND_CAP_USD=5`.
2. Make one intake call on the deployed site with a short sentence.
3. Check the response: `"provider": "groq"`, `"model": "openai/gpt-oss-120b"`, and a `spend` figure
   against the cap. Free tiers rate-limit: a `502 provider_error` here is usually a 429 from the
   provider, and the page falls back to the manual form.
4. For OpenAI or Anthropic instead: `INTAKE_PROVIDER=openai` with `OPENAI_API_KEY`, or `anthropic` with
   `ANTHROPIC_API_KEY`. Set the provider's own spend limit as well; the app's cap is a second line of
   defence, not the only one.

### Dry run of these steps, done locally on 22 December

The steps above were rehearsed against a local production build with a production-like environment
(`LEAD_STORE=file`, `REPORT_STORE=file`, `NEXT_PUBLIC_SITE_URL` set, no provider or email keys):

- `npm run smoke -- http://127.0.0.1:3100`: 8 of 9 checks pass. The one failure is the script refusing
  to pass a deployment that is still on the stub provider, which is the intended behaviour before a key
  is set.
- `npm run test:e2e`: 15 of 15.
- The email written to the outbox links to `NEXT_PUBLIC_SITE_URL/report?d=…`, so the absolute-URL
  requirement is real and not assumed.

What the dry run cannot prove: a real provider response, Supabase writes, Resend delivery, a Vercel
filesystem, and the deployed Lighthouse run. Those stay unproven until the accounts exist.

### After deploy: the two-minute check

```bash
npm run smoke -- https://<your-domain>
```

The script checks, and prints PASS/FAIL for each: landing page renders, report renders from a payload,
OG image returns a PNG over 10 KB, short link create and fetch, lead validation rejects a bad email,
intake is either configured or cleanly unavailable, and no request 500s. It exits non-zero if anything
fails. It does not send email or create a lead unless you add `--with-lead`; with that flag it submits
`delivered@resend.dev` so a real send can be observed without mailing a stranger.

Then three clicks by hand: fill the form, read the report, submit an email, open the emailed link.

### Rollback

Vercel keeps every deployment. **Deployments → the previous one → Promote to Production** reverts in
about ten seconds. Nothing in this app runs migrations, so a rollback has no data consequences.

## What is still unverified on the live site

Lead capture (`503 store_error`) and the confirmation email. Short links prove the Supabase URL and the
service role key work, so the lead failure is in the lead path: either `LEAD_STORE` is not `supabase` on
the deployment, or the `leads` table does not match the insert. Lighthouse has not been run against the
deployed URL, and the three customer conversations did not happen.
