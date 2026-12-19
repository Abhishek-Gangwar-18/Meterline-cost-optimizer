# Go to market

## The exact user

**The founding engineer or first Head of Engineering at a 10–40 person startup that shipped an AI
feature in the last six months.** Seed to Series A, one to four engineers, no platform team, no FinOps
function. They own the API keys personally. They picked a model in a hurry in March, shipped, and have
not looked at the choice since.

Not "AI startups". Not enterprises: they have procurement and a cloud commit. The person who feels
this is the one whose card is on the OpenAI bill and who has to explain it.

## The moment they need it

The invoice email lands and the number moved. Month one was $400, month four is $6,200, and nobody
changed anything except growth. Or a co-founder asks "why are we paying OpenAI more than we pay for
Postgres and Render combined?" That week they search: *reduce OpenAI API costs*, *GPT-4 too expensive
for classification*, *prompt caching savings*, *batch API 50% discount*, *cheaper alternative to
Claude Sonnet*. The intent is short-lived: they fix it once, badly, and move on. The tool has to be
the first useful result in that window.

## Where they spend time

- Hacker News, especially "Ask HN: how are you keeping LLM costs down" and Show HN.
- r/LocalLLaMA and r/ExperiencedDevs.
- The Latent Space and MLOps Community Discords, the AI Engineer Slack.
- Newsletters: Ben's Bites, TLDR AI, Import AI, The Batch.
- X lists of AI engineers, where cost teardowns get quote-tweeted.
- GitHub issues on `openai-node` and provider SDKs, where people complain about billing surprises.

## First 100 users in 30 days, no paid budget

1. **Ten public teardowns before launch (days 1–7).** Find ten teams who have written publicly about
   their LLM bill (blog posts, HN comments, "we spend $X"). Run their described workload through the
   tool, publish the report link with one specific finding: "Your nightly tagging job is 60% of the
   bill and could run on a $0.30 model." These are the launch assets, and each one is a real report
   URL with a link preview.
2. **Show HN with the number, not the tool (day 8).** "Show HN: A calculator that found $2.4k/month in
   a support-bot workload". The hook is the result, not the product. Answer every comment with a
   teardown of that commenter's workload.
3. **Twenty replies in existing threads (days 9–20).** Not link drops: compute the number for the
   workload the person described, then link the report. HN, Reddit, and the two Discords.
4. **Thirty cold DMs with a free teardown (days 10–25).** Target companies whose pricing page shows an
   AI feature and whose team page is under 40 people. Offer the report, not a demo.
5. **Three newsletter pitches (days 20–30).** One exclusive angle: "what 50 real workloads cost, and
   where the money actually goes". Newsletters get a story, not a link.

Expected mix at 100 signups: ~40 from HN, ~25 from Reddit and Discord replies, ~20 from DMs, ~15 from
newsletters. The number that matters is not signups, it is reports completed with an email attached.

## The one channel only Meterline could use

Meterline sits on committed-capacity contracts, so it sees what teams actually pay per task type
against list price. Nobody else has that. Publish a **Meterline Price Index** every month: median real
cost per 1,000 support chats, per 1,000 classifications, per 1,000 code completions, benchmarked
against the cheapest defensible option. Then put it inside every report: "teams your size pay $X for
this workload; you pay $Y". That turns an anonymous calculator into a benchmark, gives the press a
recurring number to cite, and it is impossible to copy without the contracts.

## What a good week one looks like

1,000 visitors, 350 reports completed, 90 emails captured (about a quarter of reports), 8 calls booked,
2 of those qualified for a committed-capacity conversation. A 0.3% report-to-customer rate on a free
tool is a good month; anything above that is a signal to invest in the channel that produced it.
