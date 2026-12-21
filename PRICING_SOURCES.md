# Pricing sources

Every price in the engine, with the official page it came from and the date it was checked.
All prices are USD per 1M tokens, standard (non-batch) tier unless stated.

Checked: **2026-12-21**. If you are reading this later, re-check the pages before trusting a number.

## Re-check log

- **2026-12-21:** every provider page re-read. Prices unchanged for OpenAI, Anthropic, Google, Mistral
  and DeepSeek. Together had dropped Qwen4 Max, Qwen3.7 Plus and Qwen3.8 Flash from its serverless
  price list, so those rows were replaced with Step 5, GLM-5.3 Flash and Qwen3.5 9B, which are on the
  list today. The Artificial Analysis Intelligence Index moved down by about three points for every
  model in the same reading; the tier thresholds were shifted by three to match (see MODEL_TIERS.md).
- **2026-12-18:** first reading of every page.

---

## OpenAI

Source: <https://platform.openai.com/docs/pricing> — checked 2026-12-21

- gpt-6.3-astra: input $8.00 / output $40.00 per 1M tokens (Short context, Standard) — <https://platform.openai.com/docs/pricing> — checked 2026-12-21
- gpt-6.2-sol: input $2.00 / output $10.00 per 1M tokens — <https://platform.openai.com/docs/pricing> — checked 2026-12-21
- gpt-6.1-terra: input $1.00 / output $5.00 per 1M tokens — <https://platform.openai.com/docs/pricing> — checked 2026-12-21
- gpt-6-luna: input $0.10 / output $0.50 per 1M tokens — <https://platform.openai.com/docs/pricing> — checked 2026-12-21
- Prompt caching: cached input $0.40 (astra), $0.10 (sol), $0.05 (terra), $0.01 (luna); 30-minute cache write $10.00 / $2.50 / $1.25 / $0.125; 12-hour cache write $20.00 / $5.00 / $2.50 / $0.25 — <https://platform.openai.com/docs/pricing> — checked 2026-12-21
- Batch API: 50% off Standard, i.e. $4.00/$20.00 (astra), $1.00/$5.00 (sol), $0.50/$2.50 (terra), $0.05/$0.25 (luna) — <https://platform.openai.com/docs/pricing> — checked 2026-12-21

Notes:
- The engine uses **Short** context rates (requests up to 272,000 input tokens). Above that, all input
  and output tokens in the request bill at the Long rate, which is double. Long-context pricing is not
  modelled because the form does not ask for context length; a workload with very large prompts will
  be under-estimated, and the report says so.
- OpenAI also sells a background mode at 30% below Standard for a 2-hour window and 40% below for 8
  hours. That is not the same thing as the Batch API, so the engine models the cleaner 50% batch rate
  only.

## Anthropic

Source: <https://docs.claude.com/en/docs/about-claude/pricing> — checked 2026-12-21

- Claude Fable 5.2: input $8.00 / output $40.00 per 1M tokens — <https://docs.claude.com/en/docs/about-claude/pricing> — checked 2026-12-21
- Claude Opus 5.5: input $4.00 / output $20.00 per 1M tokens — <https://docs.claude.com/en/docs/about-claude/pricing> — checked 2026-12-21
- Claude Sonnet 5.5: input $2.00 / output $10.00 per 1M tokens — <https://docs.claude.com/en/docs/about-claude/pricing> — checked 2026-12-21
- Claude Haiku 5.5: input $0.10 / output $0.50 per 1M tokens (prompts up to 100,000 tokens) — <https://docs.claude.com/en/docs/about-claude/pricing> — checked 2026-12-21
- Prompt caching: 5-minute cache write 1.25x input ($10.00 / $5.00 / $2.50 / $0.125), 1-hour write 2x input; cache hit $0.20 (Fable 5.2, Opus 5.5), $0.10 (Sonnet 5.5), $0.01 (Haiku 5.5) — <https://docs.claude.com/en/docs/about-claude/pricing> — checked 2026-12-21
- Batch API: 50% discount on input and output, e.g. Fable 5.2 $4.00/$20.00, Opus 5.5 $2.00/$10.00 — <https://docs.claude.com/en/docs/about-claude/pricing> — checked 2026-12-21

Notes:
- Haiku 5.5 prices by prompt length: prompts over 100,000 tokens bill $0.50/$2.50. The engine uses the
  under-100k rates and the model row says so.
- Cache discounts stack with the batch discount, which is exactly what the engine's lever order
  assumes (caching first, then batch on the post-cache cost).

## Google (Gemini)

Source: <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-21

- Gemini 4 Carbon: input $4.00 / output $20.00 per 1M tokens; context caching $0.20 (implicit only, no write fee) — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-21
- Gemini 4 Neon: input $3.00 / output $15.00 per 1M tokens; context caching $0.15 (implicit only) — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-21
- Gemini 4 Hydrogen: input $1.50 / output $7.50 per 1M tokens; context caching $0.075 (implicit only) — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-21
- Gemini 3.5 Flash-Lite: input $0.30 / output $2.50 per 1M tokens; context caching $0.03 plus storage $1.00 per 1M tokens per hour — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-21
- Batch API: 50% cost reduction — <https://ai.google.dev/gemini-api/docs/pricing> — checked 2026-12-21

Notes:
- Google warns that from 12 January 2027 cache writes on all Gemini 4 models will cost 1.25x the base
  input rate, with a 5-minute default TTL for the 95% read discount. The engine models today's prices
  (no write fee); when that date passes the Gemini 4 rows need a write price and a TTL.
- Gemini 3.8 Flash and Gemini 3.6 Flash were left out because their listed prices step up on 1
  January 2027 ($0.75/$3.75 today, $1.50/$7.50 after). A price that changes inside a month would make
  a "monthly savings" number misleading, so the catalogue uses models with stable list prices and
  Gemini 3.5 Flash-Lite as the small tier.

## Mistral

Source: <https://docs.mistral.ai/inference/pricing> — checked 2026-12-21

- Mistral Large 4: input $0.70 / output $2.10 per 1M tokens; cached input $0.07 — <https://docs.mistral.ai/inference/pricing> — checked 2026-12-21
- Mistral 5 Flash: input $0.21 / output $0.60 per 1M tokens; cached input $0.025 — <https://docs.mistral.ai/inference/pricing> — checked 2026-12-21
- Mistral 5 Nano: input $0.105 / output $0.30 per 1M tokens; cached input $0.0125 — <https://docs.mistral.ai/inference/pricing> — checked 2026-12-21
- Batch processing: 50% off — <https://mistral.ai/pricing/> (API pricing FAQ) and the Batch tab on <https://docs.mistral.ai/inference/pricing> — checked 2026-12-21

Notes:
- Mistral's marketing page sells the Vibe subscription plans; the per-token API rates live on the docs
  pricing page. Both were checked because the batch discount is documented on the marketing page.
- Cached input bills at 10% of the input price with no published write fee, so the engine treats it as
  reads only.

## DeepSeek

Source: <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-21

- deepseek-v4-pro: peak input $1.32 / output $3.96 per 1M tokens; cache hit $0.044 — <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-21
- deepseek-flash (served by DeepSeek-V4.1-Flash-1214): peak input $0.30 / output $1.20 per 1M tokens; cache hit $0.006 — <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-21
- Off-peak rates are half of peak: v4-pro $0.66/$1.98, cache hit $0.022; flash $0.15/$0.60, cache hit $0.003 — <https://api-docs.deepseek.com/quick_start/pricing> — checked 2026-12-21

Notes:
- Peak hours are 01:00-04:00 and 06:00-10:00 UTC, Monday to Friday, excluding Chinese public holidays;
  everything else is off-peak. The engine uses **peak** rates as the baseline (an upper bound on what a
  team pays) and models the 50% off-peak rate as the batch lever, because the off-peak window is the
  discount you get for letting work wait.
- DeepSeek publishes two models, not three. The catalogue lists both rather than inventing a mid tier.

## Together (open-weight models)

Source: <https://www.together.ai/pricing> — checked 2026-12-21

- Step 5: input $1.00 / output $2.70 per 1M tokens; cached input $0.10 — <https://www.together.ai/pricing> — checked 2026-12-21
- GLM-5.3 Flash: input $0.15 / output $0.50 per 1M tokens; cached input $0.03 — <https://www.together.ai/pricing> — checked 2026-12-21
- Qwen3.5 9B: input $0.17 / output $0.25 per 1M tokens — <https://www.together.ai/pricing> — checked 2026-12-21

Notes:
- **Batch: no discount modelled.** Together runs a batch API with "discounts on selected models"
  (<https://docs.together.ai/docs/batch-inference>) but no per-model batch rate was published on the
  pricing page at the check date. Rather than invent a percentage, the engine assumes 0% for Together
  and the report says so.
- Three Together rows from the 18 December reading (Qwen4 Max, Qwen3.7 Plus, Qwen3.8 Flash) were no
  longer on Together's serverless price list on 21 December and were replaced. This is the sort of
  thing a check date is for: a catalogue without one goes quietly stale.

---

## Quality benchmark

- Artificial Analysis Intelligence Index for every model above:
  <https://artificialanalysis.ai/leaderboards/models> — checked 2026-12-21. Scores and the tier rules
  are in [MODEL_TIERS.md](MODEL_TIERS.md).

## How the engine uses these numbers

- Baseline cost = requests × (input tokens × input price + output tokens × output price) / 1M.
- Cached prefix = input tokens × prefix share, billed at the cache read price; the rest at the input
  price. Where a write premium exists, writes are capped by the number of cache windows per month
  (OpenAI 30 minutes = 1,440; Anthropic 5 minutes = 8,640).
- Batch discount applies only to the share of requests that can wait, and only where a discount is
  published for that model.
- Committed capacity is a flat 20% off the post-lever spend, applied last.
