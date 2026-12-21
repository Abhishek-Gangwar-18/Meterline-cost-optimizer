# Model quality tiers

## The rule

Every model gets a tier per task type from **one public number**: its score on the
[Artificial Analysis Intelligence Index](https://artificialanalysis.ai/leaderboards/models), read on
**21 December 2026**. The index is a composite of reasoning, knowledge and coding evaluations run by a
third party, which makes it the closest thing to a neutral ranking across providers.

The index is turned into a tier with thresholds that differ by task type, because "good enough" is a
different bar for tagging support tickets than for an agent that edits a codebase:

| Task type | Frontier | Strong | Mid | Light |
| --- | --- | --- | --- | --- |
| Chat | ≥ 57 | ≥ 42 | ≥ 25 | < 25 |
| Classification / extraction | ≥ 47 | ≥ 32 | ≥ 17 | < 17 |
| Summarisation | ≥ 52 | ≥ 37 | ≥ 22 | < 22 |
| Code generation | ≥ 57 | ≥ 42 | ≥ 27 | < 27 |
| RAG / Q&A | ≥ 52 | ≥ 37 | ≥ 22 | < 22 |
| Agentic / multi-step | ≥ 57 | ≥ 45 | ≥ 29 | < 29 |

A user's quality requirement maps to the lowest tier the engine will accept:
**must stay frontier → Frontier**, **good enough is fine → Strong**, **cheapest that works → Light**.

Implementation: `src/lib/tiers.ts`. The thresholds are the only judgment in the model-selection path,
and they are visible and testable rather than buried in prose.

## Why the thresholds moved on 21 December

On 20 December the same reading scored Claude Fable 5.2 at 65 and GPT-6.3 Astra at 64. On 21 December
the same models read 62 and 61, and every other model in the catalogue dropped by about three points
too. A uniform drop across unrelated models is a change of scale, not of quality, so the thresholds
moved down by three to preserve their meaning. Leaving them fixed would have demoted half the
catalogue on a measurement change, which is exactly the kind of silent drift a check date is supposed
to catch.

One model did change tier at the boundary: Gemini 4 Carbon read exactly 60 against a frontier bar of
60 on 20 December, and reads 55 against a bar of 57 today, so it is now Strong for chat and code. The
report shows the tier next to the price, so the change is visible rather than hidden.

## Why the thresholds differ

- **Chat and agentic** get the highest bar. Users notice a weak chat model immediately, and in a
  multi-step agent a small error compounds across steps.
- **Code** also asks for the frontier bar: a model that writes code that does not compile costs more in
  review time than it saves in tokens. The mid bar is higher than chat's because a mid-tier coding
  model is a bigger risk than a mid-tier chat model.
- **Classification and extraction** get the lowest bars. The output is structured and usually checked
  by code or spot review, so a smaller model can be genuinely sufficient.
- **Summarisation and RAG** sit in between: humans read the output, but the source text is supplied in
  the prompt, which lowers the reasoning load.

## Every model, its index, and its tier

Scores are the Artificial Analysis Intelligence Index at the 21 December check. "n/a" means the model
was not on the leaderboard that day; those rows use a manual tier and are flagged below.

| Model | Provider | Index | Chat | Classification | Summarisation | Code | RAG | Agentic |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GPT-6.3 Astra | OpenAI | 61 | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| GPT-6.2 Sol | OpenAI | 54 | Strong | Frontier | Frontier | Strong | Frontier | Strong |
| GPT-6.1 Terra | OpenAI | 47 | Strong | Frontier | Strong | Strong | Strong | Strong |
| GPT-6 Luna | OpenAI | 24 | Light | Mid | Mid | Light | Mid | Light |
| Claude Fable 5.2 | Anthropic | 62 | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| Claude Opus 5.5 | Anthropic | 55 | Strong | Frontier | Frontier | Strong | Frontier | Strong |
| Claude Sonnet 5.5 | Anthropic | 52 | Strong | Frontier | Frontier | Strong | Frontier | Strong |
| Claude Haiku 5.5 | Anthropic | 34 | Mid | Strong | Mid | Mid | Mid | Mid |
| Gemini 4 Neon | Google | 59 | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier |
| Gemini 4 Carbon | Google | 55 | Strong | Frontier | Frontier | Strong | Frontier | Strong |
| Gemini 4 Hydrogen | Google | 50 | Strong | Frontier | Strong | Strong | Strong | Strong |
| Gemini 3.5 Flash-Lite | Google | n/a | Light | Light | Light | Light | Light | Light |
| Mistral Large 4 | Mistral | 24 | Light | Mid | Mid | Light | Mid | Light |
| Mistral 5 Flash | Mistral | 37 | Mid | Strong | Strong | Mid | Strong | Mid |
| Mistral 5 Nano | Mistral | 33 | Mid | Strong | Mid | Mid | Mid | Mid |
| DeepSeek V4 Pro | DeepSeek | n/a | Light | Light | Light | Light | Light | Light |
| DeepSeek V4.1 Flash | DeepSeek | 38 | Mid | Strong | Strong | Mid | Strong | Mid |
| Step 5 | Together (open weights) | 36 | Mid | Strong | Mid | Mid | Mid | Mid |
| GLM-5.3 Flash | Together (open weights) | 26 | Mid | Mid | Mid | Light | Mid | Light |
| Qwen3.5 9B | Together (open weights) | n/a | Light | Light | Light | Light | Light | Light |

## Where I had to use judgment

1. **Three models have no leaderboard entry at the 21 December check.** Gemini 3.5 Flash-Lite (12 on 20
   December), DeepSeek V4 Pro (23 on 20 December) and Qwen3.5 9B have manual tiers, marked
   `manualTier` in `models.ts` so the gap is visible in code. For the first two I used the last score I
   had seen and the fact that both are clearly in the light range; for Qwen3.5 9B I used its size. A
   manual tier applies to every task type, which is why DeepSeek V4 Pro reads Light even for
   classification, where its last score would have made it Mid.
2. **Index scores are per reasoning effort.** The leaderboard reports several configurations per model
   (for example "Max" and "High" effort). I used the highest published configuration for each model,
   because that is what a team gets when it turns reasoning on. A team running a model at low effort is
   effectively on a cheaper, weaker configuration, which the tool does not model.
3. **A provider's flagship is not automatically frontier.** Mistral Large 4 scores 24 while Mistral 5
   Flash scores 37, and DeepSeek V4 Pro trails its own Flash model. The tool will happily recommend the
   cheaper sibling for chat. That is the point of the tool, but it is the sort of recommendation that
   needs the benchmark link next to it, which the report shows.
4. **The thresholds are mine.** They are one constant in one file, and the 21 December shift is
   documented above rather than done quietly.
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
