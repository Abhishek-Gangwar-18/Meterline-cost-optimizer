# Model quality tiers

## The rule

Every model gets a tier per task type from **one public number**: its score on the
[Artificial Analysis Intelligence Index](https://artificialanalysis.ai/leaderboards/models), read on
**18 December 2026**. The index is a composite of reasoning, knowledge and coding evaluations run by a
third party, which makes it the closest thing to a neutral ranking across providers.

The index is turned into a tier with thresholds that differ by task type, because "good enough" is a
different bar for tagging support tickets than for an agent that edits a codebase:

| Task type | Frontier | Strong | Mid | Light |
| --- | --- | --- | --- | --- |
| Chat | ≥ 60 | ≥ 45 | ≥ 28 | < 28 |
| Classification / extraction | ≥ 50 | ≥ 35 | ≥ 20 | < 20 |
| Summarisation | ≥ 55 | ≥ 40 | ≥ 25 | < 25 |
| Code generation | ≥ 60 | ≥ 45 | ≥ 30 | < 30 |
| RAG / Q&A | ≥ 55 | ≥ 40 | ≥ 25 | < 25 |
| Agentic / multi-step | ≥ 60 | ≥ 48 | ≥ 32 | < 32 |

A user's quality requirement maps to the lowest tier the engine will accept:
**must stay frontier → Frontier**, **good enough is fine → Strong**, **cheapest that works → Light**.

Implementation: `src/lib/tiers.ts`. The thresholds are the only judgment in the model-selection path,
and they are visible and testable rather than buried in prose.

## Why the thresholds differ

- **Chat and agentic** get the highest bar (60). Users notice a weak chat model immediately, and in a
  multi-step agent a small error compounds across steps.
- **Code** also asks for 60 at the frontier end: a model that writes code that does not compile costs
  more in review time than it saves in tokens. The mid bar is higher than chat's (30 vs 28) because a
  mid-tier coding model is a bigger risk than a mid-tier chat model.
- **Classification and extraction** get the lowest bars (50 / 35 / 20). The output is structured and
  usually checked by code or spot review, so a smaller model can be genuinely sufficient.
- **Summarisation and RAG** sit in between: humans read the output, but the source text is supplied in
  the prompt, which lowers the reasoning load.

## Every model, its index, and its tier

Scores are the Artificial Analysis Intelligence Index at the check date. "n/a" means the model was not
on the leaderboard yet; those rows use a manual tier and are flagged below.

| Model | Provider | Index | Chat | Classification | Summarisation | Code | RAG | Agentic |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GPT-6.3 Astra | OpenAI | 64 | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| GPT-6.2 Sol | OpenAI | 57 | Strong | Frontier | Frontier | Strong | Frontier | Strong |
| GPT-6.1 Terra | OpenAI | 51 | Strong | Frontier | Strong | Strong | Strong | Strong |
| GPT-6 Luna | OpenAI | 28 | Mid | Mid | Mid | Light | Mid | Light |
| Claude Fable 5.2 | Anthropic | 65 | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| Claude Opus 5.5 | Anthropic | 59 | Strong | Frontier | Frontier | Strong | Frontier | Strong |
| Claude Sonnet 5.5 | Anthropic | 55 | Strong | Frontier | Frontier | Strong | Frontier | Strong |
| Claude Haiku 5.5 | Anthropic | 37 | Mid | Strong | Mid | Mid | Mid | Mid |
| Gemini 4 Neon | Google | 62 | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| Gemini 4 Carbon | Google | 60 | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| Gemini 4 Hydrogen | Google | 54 | Strong | Frontier | Strong | Strong | Strong | Strong |
| Gemini 3.5 Flash-Lite | Google | 12 | Light | Light | Light | Light | Light | Light |
| Mistral Large 4 | Mistral | 26 | Light | Mid | Mid | Light | Mid | Light |
| Mistral 5 Flash | Mistral | 40 | Mid | Strong | Strong | Mid | Strong | Mid |
| Mistral 5 Nano | Mistral | 36 | Mid | Strong | Mid | Mid | Mid | Mid |
| DeepSeek V4 Pro | DeepSeek | 23 | Light | Mid | Light | Light | Light | Light |
| DeepSeek V4.1 Flash | DeepSeek | 41 | Mid | Strong | Strong | Mid | Strong | Mid |
| Qwen4 Max | Together (open weights) | 43 | Mid | Strong | Strong | Mid | Strong | Mid |
| Qwen3.7 Plus | Together (open weights) | n/a | Mid | Mid | Mid | Mid | Mid | Mid |
| Qwen3.8 Flash | Together (open weights) | 28 | Mid | Mid | Mid | Light | Mid | Light |
| Qwen3.5 9B | Together (open weights) | n/a | Light | Light | Light | Light | Light | Light |

## Where I had to use judgment

1. **Qwen3.7 Plus and Qwen3.5 9B have no leaderboard entry yet.** They are placed by their position in
   the Qwen family and their published size (a 9B open-weight model is a light-tier model for
   open-ended work), not by a score. Both are marked `manualTier` in `models.ts` so the gap is visible
   in code, and the report says so if one is recommended.
2. **Index scores are per reasoning effort.** The leaderboard reports several configurations per model
   (for example "Max" and "High" effort). I used the highest published configuration for each model,
   because that is what a team gets when it turns reasoning on. A team running a model at low effort
   is effectively on a cheaper, weaker configuration, which the tool does not model.
3. **A provider's flagship is not automatically frontier.** Mistral Large 4 and DeepSeek V4 Pro score
   below their own smaller siblings on the index, so the tool will happily recommend Mistral 5 Flash
   over Mistral Large 4 for chat. That is the point of the tool, but it is the sort of recommendation
   that needs the benchmark link next to it, which the report shows.
4. **The thresholds are mine.** Moving the chat frontier bar from 60 to 55 would pull Gemini 4
   Hydrogen and Claude Sonnet 5.5 into the frontier tier. I kept 60 because the cost of a weak chat
   model is visible to end users, and I would rather under-promise on a downgrade than break someone's
   product. The thresholds are one constant in one file, so the decision is easy to revisit.
5. **Task types are not benchmarks.** The index is a general composite; there is no per-task
   leaderboard that covers all six providers at the check date. The per-task thresholds are the
   adjustment for that, not a claim that the index measures summarisation specifically. Where a task
   has a strong public benchmark (SWE-bench for code), it is the reason the code bar is the strictest
   of the six.

## Links

- Artificial Analysis Intelligence Index: <https://artificialanalysis.ai/leaderboards/models>
- LMArena text leaderboard (human preference, used as a sanity check on the frontier chat tier):
  <https://lmarena.ai/leaderboard/text>
- SWE-bench leaderboards (why code has the strictest mid-tier bar): <https://www.swebench.com/>
- Provider model documentation for each model's positioning: see the pricing URLs in
  [PRICING_SOURCES.md](PRICING_SOURCES.md).
