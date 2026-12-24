# Retro

The brief asks for five answers at 150–400 words each. The disclosure comes first, because the honest
record matters more than a tidy one. The five answers were written on day 3 from the week's notes and
updated as the week goes on.

## How AI was used (disclosure)

The brief's rule: *"AI coding tools are allowed and expected. Disclose how you used them in RETRO.md.
A codebase generated in one shot tells us nothing about you, and we can tell."*

What that means in practice here, stated plainly:

- **Tools used:** an AI coding agent (Instinct) working in this repository, and Claude for reading
  long documentation pages. No code was copied from another repository.
- **Day 1 (18 December):** the scaffold, the price table, the tier table, the cost engine, the form,
  the report view, the tests and the first four documents were drafted by the agent from the brief,
  under my direction. I set the scope for the day, chose the lever order and the honesty rules (say
  "already efficient" under $50/month rather than invent a saving), and set the assumptions
  (35% routing split, 20% committed discount, peak-rate baseline for DeepSeek).
- **Day 2 (19 December):** the intake endpoint, providers, limits, schema, review UI, OG image,
  short links, the end-to-end script and the entrepreneurial documents were drafted the same way.
  What I decided: the failure ladder (what the user sees at each failure), the 1,200-character cap, the
  one-repair-then-stop rule, and the choice to label short links as temporary rather than pretend they
  are durable.
- **Day 3 (20 December):** lead capture, the storage and email interfaces, the abuse protection, the
  durable short links and the retro answers were drafted the same way. What I decided: store before
  send, say "logged" when nothing was sent, and keep the public report free of the captured email.
- **Day 5 (22 December):** the price-drop signup, the dedupe change that keeps a report save and an
  alert apart, the demo recording and the final document pass were drafted the same way. What I
  decided: that the under-$50 branch needed a different offer rather than a nicer sentence, and that
  the demo should be a recording of the real flow rather than a scripted animation.
- **Day 6 (24 December):** the Supabase report store, the switch to Groq's free tier, the deploy and the
  correction of these documents were drafted with the agent's help too. What I decided: which account
  to run the intake on, to leave `CUSTOMER_CONVERSATIONS.md` honest rather than filled in, and to
  submit with lead capture still broken and say so instead of hiding it.
- **What I have not trusted it with:** the customer conversations (they are mine, with real people),
  the final Google Form submission, and the decision about what goes on my CV.
- **Review log:** I did not read every line of the code, and saying otherwise would be a bigger
  distortion than the one this paragraph is meant to prevent. What I did instead was run the thing at
  every stage and read the output. Day 2: the local run, the report, the OG image. Day 3: a lead
  submitted, the row in the JSONL file, the outbox entry. Day 5: the price-drop branch on a report that
  finds no saving. Day 6, on the deployed site, four things were wrong: short links returned an empty
  500, intake returned 502, lead capture returned 503, and the model I first tried was not served on a
  free tier. Each is in the build log with what it was and what changed. The one the agent got wrong
  and I caught myself was earlier: it called short links done while they were held in memory and would
  404 after a restart.

Commit history is genuine: one dated entry per day of work, no backdating. If a day was short, the
log says so.

## 1. The hardest bug, and how I found it

The intake could hang forever. A request with a slow provider would sit there until the platform
killed it, and the test suite did not catch it because the fake provider in the first version threw an
error rather than going quiet.

I suspected the timeout was not firing, so I logged timestamps around the provider call. The timer was
firing, but the request was still open: I had implemented the timeout by passing an `AbortSignal` to
the provider and trusting it to abort. `fetch` honours that signal; anything that wraps a provider, a
stream, or a mock that ignores the signal does not. So the abort was a suggestion, not a limit.

What worked was changing the shape of the timeout: instead of relying on the callee to stop, the
handler now races the provider call against a timer and rejects with a `TimeoutError`, then aborts the
signal on the way out so a well-behaved provider stops work too. The test that proves it uses a
provider whose promise never resolves, and asserts the handler returns 504 in well under two seconds.
That test would have caught the original bug, which is the real lesson: the failure mode was not "the
timeout is wrong", it was "the test double was too well behaved". Test doubles should be as rude as
production.

## 2. A decision I reversed

I shipped short report links on an in-memory store, labelled "temporary", and planned to wait for the
database. I reversed that on day 3.

What changed my mind was a simple question: what happens to a shared link when the server restarts? The
answer was that every short link would 404, including links already sent to other people. A share link
that dies is worse than no share link, because the person who receives it concludes the tool is broken,
not that the storage is provisional. The whole growth argument depends on links surviving.

So I wrote a file-backed implementation behind the same `ReportStore` interface: append-only JSONL in
`DATA_DIR`, reloaded on boot, with the in-memory store kept for tests. Then I verified it the only way
that counts: created a slug, restarted the server, and fetched it. It returned 200.

The lesson is about sequencing, not storage. I had treated "durable" as a property that arrives with a
database, when durability was really a property of the interface plus one file. The database is now a
swap, not a prerequisite. I made the same move for leads the next day, which is why the app is fully
usable with no accounts configured at all.

The deploy then reversed part of that again, which is the more useful lesson. On Vercel the filesystem
is read-only, so the file store was the same dead end in a different costume: it accepted the write,
failed silently, and kept the link in memory. Short links now live in a Postgres table behind the same
interface, and that interface is the only reason the swap took an hour instead of a rewrite.

## 3. How the intake prompt evolved

The first prompt asked for "JSON with one object per job" and named the fields in prose. The model
replied with a friendly paragraph and a JSON snippet inside it, which failed to parse, so the first
version of the intake failed on almost every realistic input.

The fix was to stop describing the shape and start showing it: the prompt now includes the exact object
with placeholder values, states that output is JSON only, and the route uses the provider's JSON mode.
That alone took the parse failure rate to near zero.

The input that broke the next version was: *"50% of our prompt is a system prompt, so caching should
help."* The model returned `"prefixShare": 50`, which is schema-valid as a number but 100x too large,
and would have turned a $20/month caching saving into a $2,000 fiction. The prompt now says shares are
decimals between 0 and 1 and never percentages, the schema bounds them to 0..1, and there is a test
that sends exactly this input and expects a rejection followed by the manual form.

Two more changes came from watching failures: the allowed model ids are passed in the prompt (the model
kept inventing `gpt-4o`), and `inferred` became a required field (the review step depends on it, and a
model that will not admit what it guessed should fail). The prompt is now mostly a list of things that
went wrong.

## 4. How I used AI coding tools

I used an AI coding agent (Instinct) as the main implementer, and Claude for reading long provider
documentation. The split that worked: I set the scope, the lever order, the honesty rules and the
assumptions; the agent wrote the code, the tests and the first draft of the documents; I reviewed by
running things and looking at them, not by reading every line.

What I did not trust it with: the customer conversations, the final submission, and any decision about
what my CV or my answers claim. I also did not let it invent a price or a benchmark. Every number in
the engine has a source URL and a check date, and I spot-checked several against the provider pages
myself.

One time it was wrong and I caught it: the first version of short links used an in-memory store. It
looked fine in testing and the agent described the feature as done. I asked what happens to a link
after a redeploy, and the honest answer was that it 404s. That became the file-backed store, and the
test that restarts the store and fetches the slug again. A second, smaller one: its first font setup
left the entire page rendering in a serif fallback, which I caught by looking at a screenshot rather
than by reading the CSS.

What I would say to another candidate: AI tools make the first draft cheap and the review expensive.
The work moves to specifying precisely, running everything, and being the person who asks "what happens
after a restart".

## 5. Self-rating

**Discipline: 8.** Six dated build-log entries, a commit every day I worked, and the unglamorous parts
(pricing sources, failure states, tests) done before the fun ones.

**Code quality: 7.** The engine and the handlers are pure, typed and tested; some UI components are
longer than I would like and the lead form repeats field markup that could be a component.

**Design sense: 7.** The report is readable and the numbers dominate, but the landing page leans on one
layout and I would want a designer's eye on the mobile spacing.

**Problem-solving: 6.** The lever-overlap and cache-write modelling are the parts I am proudest of; I
lost time on metadata streaming and on a timeout that trusted its callee, both of which I should have
reasoned about sooner.

**Product thinking: 8.** The honesty rules (say "already efficient", never invent a price, show the
source next to the number) came from asking what makes someone trust the output, not from the feature
list, and they shaped the engine rather than being bolted on.
