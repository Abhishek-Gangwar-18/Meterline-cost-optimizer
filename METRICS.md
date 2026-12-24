# Metrics

## North Star

**Qualified reports per week**: reports where the user captured the result with an email *and* the
report found at least $200/month of savings.

Why not visitors or reports: the tool is free, used a few times a year, and its job is to produce
sales conversations. A report nobody saved is a bounce. A saved report with no savings is a dead end
for Meterline. This one number counts exactly the moments where the tool did its job for the user and
for the business at the same time.

## Three input metrics

1. **Report completion rate** (landing → report rendered). Measures whether the form is short enough
   and whether the plain-English intake actually works. If this drops, the tool is asking for too much
   before it gives anything back.
2. **Intake success rate** (plain-English attempts that produce a validated workload, by failure
   reason). The AI is the riskiest part of the funnel and the easiest to make worse. A timeout spike
   and a validation-failure spike need different fixes.
3. **Savings distribution** (share of reports above $50, $200, $1,000 a month). This is the product
   quality metric: if most reports say "you are already efficient", there is nothing to sell and the
   landing copy is attracting the wrong person.

## What I would instrument first

- The intake endpoint: status code, reason for failure, latency, tokens and cost per call. Without
  cost per call the spend cap is a guess.
- Funnel events in order: page view, form started, first line completed, report generated, email
  submitted, call requested. Each step as a count, so the drop-off is visible on day one.
- Share actions: report link copied, short link created, OG image requested. The share loop is the
  growth assumption; it needs its own number.
- Savings bucket per report, so the median is visible, not just the average.

## What would make me change direction

- **Report → email below 10% after 500 reports.** The report is not valuable enough to save, and the
  lead-gen premise is wrong. Change the offer, not the copy.
- **Median savings below $50/month.** The tool is telling most visitors they are fine. Either the
  target user is wrong (too small, too early) or the price table is missing the levers that matter.
- **Fewer than 5% of reports above $1,000/month.** There is no one for Meterline to call. That is the
  signal to stop optimising the calculator and go sell committed capacity directly.
- **Intake success below 85%.** The AI is costing more attention than it saves, and the manual form
  should become the default path.
- **Fewer than 2% of saved reports booked a call.** The threshold for offering the call is wrong, or
  the CTA is invisible on mobile.

The number that would make me stop entirely: if 1,000 reports produce zero calls booked over a month
of active distribution, the tool is a portfolio piece, not a business, and I would say so.
