# Deploy and production checklist

The build is **unverified in production** until every line below is proven. Local tests, a local
production build and a local restart prove the code; they do not prove a host, a provider or an inbox.

## Checklist

| # | What must be true | How it is proven | Status |
| --- | --- | --- | --- |
| 1 | Builds and runs with no keys | `npm install && INTAKE_PROVIDER=stub npm run dev`, then a full report | **Proven** (18–20 Dec, local) |
| 2 | Unit, integration and end-to-end suites pass | `npm run test` (45), `npm run test:e2e` (15), lint, typecheck, build | **Proven** (local) |
| 3 | Lighthouse mobile meets the brief | Local production build: 99 performance / 100 accessibility / 100 best practices | **Proven locally**, not on the deployed URL |
| 4 | A real provider call works inside the cap | One intake call with `OPENAI_API_KEY` set and `LLM_DAILY_SPEND_CAP_USD=5`; check usage in the provider dashboard | **Unproven**, needs a key |
| 5 | Durable storage on the host, not local files | `LEAD_STORE=supabase`, submit a lead, restart/redeploy, query the row | **Unproven**, needs Supabase |
| 6 | Live email delivery | `RESEND_API_KEY` + verified `EMAIL_FROM`, submit a lead, receive it, check the Resend log | **Unproven**, needs Resend |
| 7 | Short links survive a redeploy on the host | Create a short link, redeploy, open it | **Unproven**, needs a shared store or a writable volume |
| 8 | GitHub repo with green CI | Push, confirm the workflow passes on `main` | **Unproven**, needs his repo |
| 9 | Deployed URL reachable | Open it cold, run `npm run smoke -- https://…` | **Unproven**, needs a deploy |
| 10 | Lighthouse on the deployed URL | Run Lighthouse against the live URL, mobile preset | **Unproven** |
| 11 | Three real customer conversations | Notes in `CUSTOMER_CONVERSATIONS.md` | **Unproven**, needs him |

Anything still marked unproven is a claim nobody has tested. Do not describe the app as production-ready
until lines 4 to 10 are green.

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
| `NEXT_PUBLIC_SITE_URL` | Yes | `https://<your-domain>` (no trailing slash). OG image URLs and email links use it |
| `LEAD_STORE` | Yes | `supabase` |
| `SUPABASE_URL` | Yes | `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | service role key, server-side only, never `NEXT_PUBLIC_` |
| `RESEND_API_KEY` | Yes for email | `re_...` |
| `EMAIL_FROM` | Yes for email | `Meterline <reports@yourdomain>` (domain must be verified in Resend) |
| `INTAKE_PROVIDER` | Yes | `openai` (or `anthropic`) |
| `OPENAI_API_KEY` | Yes for intake | project key with a $5/day budget limit set in the OpenAI dashboard |
| `INTAKE_MODEL` | Optional | `gpt-6-luna` |
| `LLM_DAILY_SPEND_CAP_USD` | Yes | `5` |
| `REPORT_STORE` | No | Leave unset. File store works only on a writable volume; on Vercel short links fall back to per-instance memory |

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

### Resend

1. Create an API key, verify the sending domain, set `RESEND_API_KEY` and `EMAIL_FROM`.
2. Submit a lead on the deployed report with an address you can read.
3. Check the message arrived **and** check Resend's log for the send. A 200 from our API with
   `"email": "sent"` means Resend accepted it, not that it was delivered; the log is the proof.

### Provider key and cap

1. Create a project key in the provider dashboard and set a **$5/day budget limit there as well**. The
   app's own cap is a second line of defence, not the only one.
2. Set `INTAKE_PROVIDER=openai`, `OPENAI_API_KEY`, `INTAKE_MODEL`, `LLM_DAILY_SPEND_CAP_USD=5`.
3. Make one intake call on the deployed site with a short sentence.
4. Check the provider dashboard for that request's token usage and cost. It should be fractions of a
   cent. Then check the API response includes `"provider": "openai"` and no `"notes"` mentioning the
   stub.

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

## What I cannot verify without his accounts

One line: a real provider call, Supabase storage, Resend delivery, the GitHub push, the deployed URL and
its Lighthouse run all need accounts only he can create.
