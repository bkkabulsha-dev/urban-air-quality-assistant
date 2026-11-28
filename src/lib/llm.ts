/**
 * The one AI adapter. Every LLM call in the app goes through `llm.generate`.
 *
 * The provider and model come from environment variables, so switching needs
 * no code change:
 *   LLM_PROVIDER = gemini (default) | anthropic | openai | deepseek
 *   LLM_MODEL    = optional; each provider has a sensible default
 * Keys: GEMINI_API_KEY, ANTHROPIC_API_KEY, OPENAI_API_KEY, DEEPSEEK_API_KEY.
 *
 * `generate` asks for JSON, parses it and validates it with the given Zod
 * schema. It never retries by itself; callers decide what a failure means.
 */
import { z } from "zod";

export const LLM_PROVIDERS = [
  "gemini",
  "anthropic",
  "openai",
  "deepseek",
] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];

const DEFAULT_MODELS: Record<LlmProvider, string | null> = {
  gemini: "gemini-flash-latest",
  anthropic: "claude-haiku-5-5",
  openai: null, // must be set with LLM_MODEL
  deepseek: "deepseek-chat",
};

const KEY_NAMES: Record<LlmProvider, string> = {
  gemini: "GEMINI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
};

export const PROVIDER_NAMES: Record<LlmProvider, string> = {
  gemini: "Google Gemini",
  anthropic: "Anthropic Claude",
  openai: "OpenAI",
  deepseek: "DeepSeek",
};

export type LlmErrorKind =
  "not-configured" | "rate-limited" | "unavailable" | "bad-response";

/** An LLM failure whose message is safe to log or show (no keys, no prompts). */
export class LlmError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

/** One turn of a conversation. */
export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
}

export interface GenerateRequest<T> {
  /** Fixed instructions and server-built data. User-typed text never goes here. */
  system: string;
  /**
   * Either one prompt, or a conversation whose user turns carry the
   * user's own text, kept apart from the system instructions.
   */
  prompt: string | ChatMessage[];
  schema: z.ZodType<T>;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface LlmClient {
  provider: LlmProvider;
  model: string;
  generate<T>(request: GenerateRequest<T>): Promise<T>;
}

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

interface RawCall {
  system: string;
  messages: ChatMessage[];
  jsonSchema: Record<string, unknown>;
  temperature: number;
  maxOutputTokens: number;
  /** Gemini 3+ reasoning depth; undefined = the model's default. */
  thinking?: ThinkingLevel;
}

export const THINKING_LEVELS = ["low", "medium", "high"] as const;
export type ThinkingLevel = (typeof THINKING_LEVELS)[number];

/**
 * LLM_THINKING = low | medium | high. When unset, use "low" for the default
 * Gemini alias (verified: about twice as fast). Other models get their own
 * default, because older Gemini models reject this setting.
 */
export function resolveThinking(
  env: Env,
  provider: LlmProvider,
  model: string | null,
): ThinkingLevel | undefined {
  const value = env.LLM_THINKING?.trim().toLowerCase();
  if (value && (THINKING_LEVELS as readonly string[]).includes(value)) {
    return provider === "gemini" ? (value as ThinkingLevel) : undefined;
  }
  return provider === "gemini" && model === DEFAULT_MODELS.gemini
    ? "low"
    : undefined;
}

const TIMEOUT_MS = 45_000;

/** JSON Schema for the provider, without the keys some providers reject. */
export function toProviderJsonSchema(
  schema: z.ZodType,
): Record<string, unknown> {
  const json = z.toJSONSchema(schema, { unrepresentable: "any" }) as Record<
    string,
    unknown
  >;
  delete json.$schema;
  return json;
}

/** Pulls the JSON object out of a reply, tolerating ```json fences. */
export function extractJson(text: string): unknown {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const body = fenced ? fenced[1] : trimmed;
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(body.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
    throw new LlmError("bad-response", "The AI reply was not valid JSON");
  }
}

function errorForStatus(status: number): LlmError {
  if (status === 429) {
    return new LlmError("rate-limited", "The AI service is busy (rate limit)");
  }
  if (status === 401 || status === 403) {
    return new LlmError("not-configured", "The AI API key was rejected");
  }
  if (status === 404) {
    return new LlmError("not-configured", "The AI model name was not found");
  }
  return new LlmError("unavailable", `The AI service failed (HTTP ${status})`);
}

async function postJson(
  fetchFn: FetchFn,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new LlmError(
      "unavailable",
      timedOut
        ? "The AI service took too long"
        : "Could not reach the AI service",
    );
  }
  if (!response.ok) throw errorForStatus(response.status);
  return response.json().catch(() => {
    throw new LlmError(
      "bad-response",
      "The AI service sent an unreadable reply",
    );
  });
}

function jsonInstruction(jsonSchema: Record<string, unknown>): string {
  return `\n\nReply with only one JSON object (no prose, no code fences) that matches this JSON Schema:\n${JSON.stringify(jsonSchema)}`;
}

type ProviderCall = (
  call: RawCall,
  ctx: { apiKey: string; model: string; fetchFn: FetchFn },
) => Promise<string>;

const PROVIDERS: Record<LlmProvider, ProviderCall> = {
  async gemini(call, { apiKey, model, fetchFn }) {
    const json = (await postJson(
      fetchFn,
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      { "x-goog-api-key": apiKey },
      {
        systemInstruction: { parts: [{ text: call.system }] },
        contents: call.messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.text }],
        })),
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: call.jsonSchema,
          temperature: call.temperature,
          maxOutputTokens: call.maxOutputTokens,
          ...(call.thinking
            ? { thinkingConfig: { thinkingLevel: call.thinking } }
            : {}),
        },
      },
    )) as {
      candidates?: {
        finishReason?: string;
        content?: { parts?: { text?: string }[] };
      }[];
      promptFeedback?: { blockReason?: string };
    };
    const candidate = json.candidates?.[0];
    const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("");
    if (!text) {
      const reason =
        json.promptFeedback?.blockReason ?? candidate?.finishReason;
      throw new LlmError(
        "bad-response",
        `The AI gave no answer${reason ? ` (${reason})` : ""}`,
      );
    }
    return text;
  },

  async anthropic(call, { apiKey, model, fetchFn }) {
    const json = (await postJson(
      fetchFn,
      "https://api.anthropic.com/v1/messages",
      { "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      {
        model,
        max_tokens: call.maxOutputTokens,
        temperature: call.temperature,
        system: call.system + jsonInstruction(call.jsonSchema),
        messages: call.messages.map((m) => ({
          role: m.role,
          content: m.text,
        })),
      },
    )) as { content?: { type: string; text?: string }[] };
    const text = json.content
      ?.filter((b) => b.type === "text")
      .map((b) => b.text ?? "")
      .join("");
    if (!text) throw new LlmError("bad-response", "The AI gave no answer");
    return text;
  },

  openai: (call, ctx) =>
    chatCompletions("https://api.openai.com/v1/chat/completions", call, ctx),
  deepseek: (call, ctx) =>
    chatCompletions("https://api.deepseek.com/chat/completions", call, ctx),
};

/** OpenAI-compatible chat completions (OpenAI, DeepSeek). */
async function chatCompletions(
  url: string,
  call: RawCall,
  {
    apiKey,
    model,
    fetchFn,
  }: { apiKey: string; model: string; fetchFn: FetchFn },
): Promise<string> {
  const json = (await postJson(
    fetchFn,
    url,
    { Authorization: `Bearer ${apiKey}` },
    {
      model,
      temperature: call.temperature,
      max_tokens: call.maxOutputTokens,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: call.system + jsonInstruction(call.jsonSchema),
        },
        ...call.messages.map((m) => ({ role: m.role, content: m.text })),
      ],
    },
  )) as { choices?: { message?: { content?: string } }[] };
  const text = json.choices?.[0]?.message?.content;
  if (!text) throw new LlmError("bad-response", "The AI gave no answer");
  return text;
}

/** Short, human-readable list of what failed validation (used for the retry). */
export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 6)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

export function resolveProvider(env: Env): LlmProvider {
  const name = (env.LLM_PROVIDER ?? "gemini").trim().toLowerCase() || "gemini";
  if (!(LLM_PROVIDERS as readonly string[]).includes(name)) {
    throw new LlmError(
      "not-configured",
      `LLM_PROVIDER "${name}" is not supported (use ${LLM_PROVIDERS.join(", ")})`,
    );
  }
  return name as LlmProvider;
}

export function createLlm(
  env: Env = process.env,
  fetchFn: FetchFn = fetch,
): LlmClient {
  const provider = resolveProvider(env);
  const model = env.LLM_MODEL?.trim() || DEFAULT_MODELS[provider];
  const keyName = KEY_NAMES[provider];
  const apiKey = env[keyName]?.trim();
  const thinking = resolveThinking(env, provider, model);

  return {
    provider,
    model: model ?? "(not set)",
    async generate<T>(request: GenerateRequest<T>): Promise<T> {
      if (!apiKey) {
        throw new LlmError(
          "not-configured",
          `${keyName} is not set up in .env.local`,
        );
      }
      if (!model) {
        throw new LlmError(
          "not-configured",
          "LLM_MODEL must be set for this provider",
        );
      }
      const text = await PROVIDERS[provider](
        {
          system: request.system,
          messages:
            typeof request.prompt === "string"
              ? [{ role: "user", text: request.prompt }]
              : request.prompt,
          jsonSchema: toProviderJsonSchema(request.schema),
          temperature: request.temperature ?? 0.4,
          maxOutputTokens: request.maxOutputTokens ?? 8192,
          thinking,
        },
        { apiKey, model, fetchFn },
      );
      const parsed = request.schema.safeParse(extractJson(text));
      if (!parsed.success) {
        throw new LlmError(
          "bad-response",
          `The AI reply did not match the format: ${describeIssues(parsed.error)}`,
        );
      }
      return parsed.data;
    },
  };
}
