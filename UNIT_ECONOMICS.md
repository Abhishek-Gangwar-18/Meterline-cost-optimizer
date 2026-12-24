# Unit economics

Rough numbers, stated assumptions and the funnel they imply. Monthly unless stated.

## What a converted customer is worth

Meterline sells committed API capacity at a discount and routes traffic. The customer is a team with a
real, growing LLM bill.

| Assumption | Value | Why |
| --- | --- | --- |
| Average committed spend | $10,000 / month | Big enough that 20% matters, small enough for a startup |
| Contract length | 12 months | Committed capacity is sold annually, that is the point of it |
| ACV | $120,000 | $10k × 12 |
| Gross margin | 20% | Buys in bulk, resells at 20% off list; a 20-point spread is the conservative case |
| Gross profit per customer | $24,000 / year | $120k × 20% |
| Retention | 12 months assumed | Below that, committed contracts are not doing their job |

So one converted customer is worth about **$24,000 of gross profit**, and a customer only makes sense
if the cost of finding them is well under that.

## CAC by channel

Founder time is priced at $100/hour: the honest cost of the alternative use of that hour.

| Channel | Cost per month | Reports | Calls | Customers | CAC |
| --- | --- | --- | --- | --- | --- |
| Show HN + teardowns (20 h) | $2,000 | 150 | 3 | 1 | $2,000 |
| Community replies (10 h) | $1,000 | 60 | 1.2 | 0.4 | $2,500 |
| Cold DM teardowns (15 h) | $1,500 | 40 | 4 | 1.2 | $1,250 |
| Newsletter placement (paid, later) | $3,000 | 200 | 4 | 1.3 | $2,300 |
| Paid search (later, $8 CPC) | $4,000 | 100 | 2 | 0.6 | $6,600 |

Blended, the first two months should land near **$2,000–2,500 CAC**, which is a tenth of the gross
profit. Paid search is the channel that breaks the model if it is turned on too early.

## The conversion rates that have to hold

From report to paying customer, with the numbers the design assumes:

| Step | Rate | Out of 1,000 reports |
| --- | --- | --- |
| Report completed | 100% | 1,000 |
| Email captured (the gate for the saved report) | 25% | 250 |
| Call booked (offered only above $1,000/month savings) | 8% of emails | 20 |
| Call → paying customer | 15% | 3 |

That is **0.3% of reports becoming customers**, at ~$2,200 CAC and $24,000 gross profit, a 10:1
payback in year one. The whole model hinges on the email rate and on the savings threshold that
decides who gets offered a call: if only 5% of reports clear $1,000/month, the call volume collapses
and the tool is a content asset rather than a lead engine.

## What would have to be true for $1M ARR in 18 months

$1M ARR at $120k ACV is **9 customers**. At a more realistic $8k/month commit ($96k ACV) it is **11
customers**. Call it 10.

At 0.3% report → customer, 10 customers needs ~3,300 reports over 18 months, about **185 reports a
month** by month 18. That is achievable with one launch plus compounding SEO on "reduce LLM API
costs". At a 1% rate (sales-assisted teardowns, which is what the DM channel is), it needs 1,000
reports total.

What has to be true: email capture holds at 25% (below 10% the funnel has no middle); at least 15% of
reports show more than $1,000/month of savings (a product risk, not a marketing one); call to close
stays above 15%; the report stays free and instant, because gating it behind a login kills the share
loop; and prices keep moving, since every provider price change is a reason to re-run a past report
and email the person who made it.

The uncomfortable version: if the average report finds $60/month rather than $600, this is a brand
asset, not a lead channel, and the honest move is to sell committed capacity directly and keep the
tool at the top of a longer funnel.
