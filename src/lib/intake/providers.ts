/**
 * Intake providers.
 *
 * The route never talks to a vendor directly: it talks to this interface, so the
 * same code path works with OpenAI, any OpenAI-compatible endpoint (Groq,
 * Together, DeepSeek, Mistral), Anthropic, or a local stub that makes no network
 * call at all. That is what lets the whole intake flow be tested and demoed
 * before a key exists, and what stops a vendor decision from leaking into the
 * business logic.
 */

export interface IntakeUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface IntakeCall {
  text: string;
  /** Present on the second attempt: the validation errors from the first reply. */
  repair?: { previous: string; errors: string };
  signal?: AbortSignal;
}

export interface IntakeProvider {
  /** "openai", "anthropic", "stub" — surfaced in the response so the UI can label it. */
  readonly name: string;
  /** Model id used for the call, for logging and cost. */
  readonly model: string;
  extract(call: IntakeCall): Promise<{ raw: string; usage: IntakeUsage }>;
}

export interface FetchLike {
  (input: string, init?: RequestInit): Promise<Response>;
}

const SYSTEM_PROMPT = `You convert a description of an LLM workload into JSON.

Rules:
- Output JSON only. No prose, no markdown fences.
- One object per distinct job in the description.
- Use only the model ids from the allowed list. If the description names a model class
  ("GPT-4-class", "a Claude model") pick the closest allowed id.
- Shares are decimals between 0 and 1, never percentages.
- List in "inferred" every field you had to guess rather than read from the text.
- Never invent a number the text does not support. If a volume is missing, use 10000 requests a month
  and mark requestsPerMonth as inferred.`;

export function buildUserPrompt(text: string, modelIds: string[]): string {
  return `Allowed model ids: ${modelIds.join(", ")}

Workload description:
"""
${text}
"""

Return JSON with this shape:
{"lines":[{"label":"","modelId":"","requestsPerMonth":0,"avgInputTokens":0,"avgOutputTokens":0,
"taskType":"chat|classification|summarization|code|rag|agentic",
"quality":"frontier|good_enough|cheapest","prefixShare":0,"batchableShare":0,
"inferred":["requestsPerMonth"]}],"notes":[""]}`;
}

export function buildRepairPrompt(call: IntakeCall, modelIds: string[]): string {
  return `${buildUserPrompt(call.text, modelIds)}

Your previous reply was rejected by schema validation:
${call.repair?.errors ?? ""}

Previous reply:
${call.repair?.previous ?? ""}

Return a corrected JSON object. JSON only.`;
}

export function openAICompatibleProvider(config: {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  modelIds: string[];
  fetchImpl?: FetchLike;
}): IntakeProvider {
  const doFetch: FetchLike = config.fetchImpl ?? ((input, init) => fetch(input, init));

  return {
    name: config.name,
    model: config.model,
    async extract(call) {
      const userContent = call.repair
        ? buildRepairPrompt(call, config.modelIds)
        : buildUserPrompt(call.text, config.modelIds);
      const response = await doFetch(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          temperature: 0,
          max_tokens: 900,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: userContent },
          ],
        }),
        signal: call.signal,
      });

      if (!response.ok) {
        throw new Error(`provider responded ${response.status}`);
      }
      const body = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const raw = body.choices?.[0]?.message?.content ?? "";
      return {
        raw,
        usage: {
          inputTokens: body.usage?.prompt_tokens ?? 0,
          outputTokens: body.usage?.completion_tokens ?? 0,
        },
      };
    },
  };
}

export function anthropicProvider(config: {
  apiKey: string;
  model: string;
  modelIds: string[];
  fetchImpl?: FetchLike;
}): IntakeProvider {
  const doFetch: FetchLike = config.fetchImpl ?? ((input, init) => fetch(input, init));

  return {
    name: "anthropic",
    model: config.model,
    async extract(call) {
      const userContent = call.repair
        ? buildRepairPrompt(call, config.modelIds)
        : buildUserPrompt(call.text, config.modelIds);
      const response = await doFetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: 900,
          temperature: 0,
          system: SYSTEM_PROMPT,
          messages: [{ role: "user", content: userContent }],
        }),
        signal: call.signal,
      });

      if (!response.ok) {
        throw new Error(`provider responded ${response.status}`);
      }
      const body = (await response.json()) as {
        content?: { type: string; text?: string }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const raw = body.content?.find((part) => part.type === "text")?.text ?? "";
      return {
        raw,
        usage: {
          inputTokens: body.usage?.input_tokens ?? 0,
          outputTokens: body.usage?.output_tokens ?? 0,
        },
      };
    },
  };
}

/**
 * Local stub. Makes no network call and costs nothing. It exists so the intake
 * flow (validation, review, fallback) can run and be tested before a provider
 * key exists, and it says so in the response: the UI labels it "local stub".
 */
export function stubProvider(modelIds: string[]): IntakeProvider {
  return {
    name: "stub",
    model: "stub",
    async extract(call) {
      const text = call.text.toLowerCase();
      const requests = /(\d[\d,]*)\s*k\b/.test(text)
        ? Number(/(\d[\d,]*)\s*k\b/.exec(text)![1]!.replace(/,/g, "")) * 1000
        : 10_000;
      const isClassification = /ticket|tag|classif|label|extract/.test(text);
      const isCode = /code|coding|refactor|program/.test(text);
      const lines = [
        {
          label: isClassification ? "Ticket tagging" : isCode ? "Code assistant" : "Chat assistant",
          modelId: modelIds[0] ?? "gpt-6.3-astra",
          requestsPerMonth: requests,
          avgInputTokens: 1200,
          avgOutputTokens: 350,
          taskType: isClassification ? "classification" : isCode ? "code" : "chat",
          quality: "good_enough",
          prefixShare: /system prompt|prompt|context/.test(text) ? 0.5 : 0.2,
          batchableShare: isClassification ? 1 : 0,
          inferred: [
            "modelId",
            "requestsPerMonth",
            "avgInputTokens",
            "avgOutputTokens",
            "prefixShare",
            "batchableShare",
          ],
        },
      ];
      return {
        raw: JSON.stringify({ lines, notes: ["Local stub: no model was called."] }),
        usage: { inputTokens: 0, outputTokens: 0 },
      };
    },
  };
}
