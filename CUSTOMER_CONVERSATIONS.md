# Customer conversations

## Status

I did not complete the three customer conversations before the submission deadline. I am writing that here plainly instead of filling this file with invented quotes, because the brief says fabricated conversations mean rejection and an honest gap is the lesser failure.

## What I did instead

- Built the pricing model so that every number in a report traces to a provider's own published price, with the date it was checked, in `PRICING_SOURCES.md`.
- Made the report print its own assumptions on the page rather than hiding them in documentation, so a reader can disagree with a specific input instead of distrusting the whole number.
- Kept the manual form as the primary path, so the tool is useful with no model call and no key at all.

## Who I would have spoken to

Three people who pay for an LLM API directly rather than through a platform: someone running a support or RAG product on a hosted model, someone running batch or classification jobs where volume dominates cost, and someone who has already switched provider once and can say what it actually cost them in engineering time.

## The questions I would have asked

1. What do you run on an LLM today, and roughly what does it cost per month?
2. How do you decide which model handles a given feature, and who makes that call?
3. Has a bill ever surprised you? What caused it?
4. If a cheaper model could do the same job, what would stop you switching?
5. What would you need to see before you trusted a tool that told you to switch?
6. Who else has to agree before a change like that ships?

## What I expect those answers would change

Two assumptions in the current build are the ones I would most expect a real conversation to overturn. First, the intake assumes every request in a workload carries the same token count even when a system prompt is shared across many users, which overstates input volume for chat products. Second, the report compares raw per-token price and mentions migration cost only in prose; if switching really costs a week of engineering, the recommendation should be weighed against that, not presented as a pure saving.
