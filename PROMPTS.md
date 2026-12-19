# Prompts

The only place an LLM is used is the plain-English intake. It turns a sentence into workload lines.
It never touches pricing, tiers or arithmetic: those are deterministic code, and the brief says the
tool must work with the AI turned off. It does — the manual form is always on the page.

Implementation: `src/lib/intake/providers.ts` (prompts and calls), `src/lib/intake/schema.ts`
(validation), `src/lib/intake/handler.ts` (timeouts, repair, caps).

## System prompt

```
You convert a description of an LLM workload into JSON.

Rules:
- Output JSON only. No prose, no markdown fences.
- One object per distinct job in the description.
- Use only the model ids from the allowed list. If the description names a model class
  ("GPT-4-class", "a Claude model") pick the closest allowed id.
- Shares are decimals between 0 and 1, never percentages.
- List in "inferred" every field you had to guess rather than read from the text.
- Never invent a number the text does not support. If a volume is missing, use 10000 requests a month
  and mark requestsPerMonth as inferred.
```

## User prompt

```
Allowed model ids: gpt-6.3-astra, gpt-6.2-sol, ... , qwen3.5-9b

Workload description:
"""
We run a support bot on GPT-4-class models, about 40k chats a month, long system prompt,
and a nightly job that tags 200k tickets.
"""

Return JSON with this shape:
{"lines":[{"label":"","modelId":"","requestsPerMonth":0,"avgInputTokens":0,"avgOutputTokens":0,
"taskType":"chat|classification|summarization|code|rag|agentic",
"quality":"frontier|good_enough|cheapest","prefixShare":0,"batchableShare":0,
"inferred":["requestsPerMonth"]}],"notes":[""]}
```

## Output schema (validated with Zod, not trusted)

```ts
{
  lines: Array<{
    label: string;                 // 1-60 chars
    modelId: string;               // must be an id from the price table
    requestsPerMonth: number;      // int, 1 .. 1e9
    avgInputTokens: number;        // int, 1 .. 1e6
    avgOutputTokens: number;       // int, 0 .. 1e6
    taskType: "chat" | "classification" | "summarization" | "code" | "rag" | "agentic";
    quality: "frontier" | "good_enough" | "cheapest";
    prefixShare: number;           // 0 .. 1
    batchableShare: number;        // 0 .. 1
    inferred: string[];            // which fields were guesses
  }>;
  notes: string[];                 // up to 5, max 200 chars each
}
```

## Why it is written this way

1. **The model ids are passed in, not recalled.** Models change every few weeks. Passing the allowed
   list means the model cannot invent a name that the price table does not have, and if it does, Zod
   rejects the whole reply instead of the engine failing on an unknown id.
2. **`inferred` is part of the schema.** The brief asks for the review step to mark which values were
   inferred. Making it a required field means the UI cannot forget to show it, and a model that
   refuses to admit what it guessed fails validation.
3. **Shares are decimals, and the prompt says so twice.** Percentages are the most common way a model
   ruins an otherwise good answer: `50` instead of `0.5` would silently 50x the caching maths. This is
   the case the validation test covers.
4. **"Never invent a number" plus a stated default.** Without a default, models either refuse to
   answer or make up a volume. A fixed, obviously-wrong default (10,000 requests) marked as inferred
   is safer: the user sees a number they can correct instead of a confident fiction.
5. **JSON object mode, temperature 0.** Same sentence in, same lines out. This is data extraction,
   not writing.
6. **One repair attempt, then stop.** If validation fails, the route retries once with the validation
   errors and the previous reply appended. That fixes the common "fenced JSON" and "percentage" cases
   for the price of one extra call. A second failure returns a typed error and the UI falls back to
   the manual form. Two calls is the ceiling, so a hostile input cannot run up a bill.

## Failure handling, in order

| Failure | What the user sees | Status |
| --- | --- | --- |
| Empty description | "Describe your workload in a sentence first." | 400 |
| Over 1,200 characters | "Keep the description under 1,200 characters. The manual form below has no limit." | 400 |
| Rate limited (8 per 10 min per IP) | "That is a lot of attempts from one connection." | 429 |
| No provider configured | "Plain-English intake is not configured on this deployment." | 503 |
| Daily spend cap reached | "The daily budget for the AI intake is used up. It resets at midnight UTC; the manual form works now." | 429 |
| Provider slower than 8s | "The model took too long to answer." | 504 |
| Provider error | "The model could not be reached. The manual form below still works." | 502 |
| Invalid JSON after the repair pass | "The model's answer did not match the workload schema, so we did not use it." | 422 |

Every one of those leaves the manual form working, which is the brief's requirement.

## What I tried that did not work

- **Asking for JSON without a schema in the prompt.** Early replies came back as a friendly paragraph
  with a JSON snippet inside it. Fixed by stating the exact object shape and using the provider's JSON
  mode.
- **Trusting the model to pick a model id.** It produced names like `gpt-4o` and `claude-sonnet`,
  which are not in the catalogue. Fixed by passing the allowed ids in the prompt and validating
  against them.
- **Accepting percentages.** One test input ("50% of the prompt repeats") produced `prefixShare: 50`,
  which would have multiplied the cache saving by 100. Fixed by the decimal rule plus the Zod bound,
  and covered by a test that sends `50` and expects a rejection.
- **Repairing in a loop.** A retry loop that kept asking until valid is a cheap way to burn a budget.
  Capped at one repair, then fall back.
- **Letting the model do the maths.** It is confidently wrong about arithmetic, and the brief wants
  the opposite split: AI for language, code for numbers. The engine never sees a model's number that
  it did not validate as a plain field.

## Local stub

`INTAKE_PROVIDER=stub` swaps in a deterministic, no-network provider so the flow can be demoed and
tested without a key. It labels itself (`provider: "stub"`) and the UI shows "local stub, no model
called", so nobody mistakes it for the real thing.
