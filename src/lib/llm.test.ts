import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createLlm,
  extractJson,
  LlmError,
  resolveThinking,
  toProviderJsonSchema,
} from "./llm";

const schema = z.object({ tip: z.string(), level: z.enum(["go", "avoid"]) });
const request = { system: "SYSTEM", prompt: "PROMPT", schema };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function geminiReply(text: string) {
  return json({ candidates: [{ content: { parts: [{ text }] } }] });
}

describe("createLlm (provider switching by env)", () => {
  it("defaults to Gemini Flash", () => {
    const llm = createLlm({ GEMINI_API_KEY: "k" });
    expect(llm.provider).toBe("gemini");
    expect(llm.model).toBe("gemini-flash-latest");
  });

  it("uses LLM_PROVIDER and LLM_MODEL", () => {
    expect(createLlm({ LLM_PROVIDER: "anthropic" }).model).toBe(
      "claude-haiku-5-5",
    );
    expect(createLlm({ LLM_PROVIDER: "DeepSeek" }).provider).toBe("deepseek");
    expect(
      createLlm({ LLM_PROVIDER: "openai", LLM_MODEL: "my-model" }).model,
    ).toBe("my-model");
  });

  it("rejects an unknown provider", () => {
    expect(() => createLlm({ LLM_PROVIDER: "skynet" })).toThrow(LlmError);
  });

  it("reports a missing key without calling the network", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const llm = createLlm({}, fetchFn);
    await expect(llm.generate(request)).rejects.toMatchObject({
      kind: "not-configured",
      message: "GEMINI_API_KEY is not set up in .env.local",
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("needs a model name for OpenAI", async () => {
    const llm = createLlm({ LLM_PROVIDER: "openai", OPENAI_API_KEY: "k" });
    await expect(llm.generate(request)).rejects.toMatchObject({
      kind: "not-configured",
    });
  });
});

describe("Gemini", () => {
  it("sends the key in a header, the system prompt separately and a JSON schema", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () =>
      geminiReply('{"tip":"Wear an N95","level":"avoid"}'),
    );
    const llm = createLlm({ GEMINI_API_KEY: "secret" }, fetchFn);
    await expect(llm.generate(request)).resolves.toEqual({
      tip: "Wear an N95",
      level: "avoid",
    });

    const [url, init] = fetchFn.mock.calls[0];
    expect(String(url)).toContain(
      "/models/gemini-flash-latest:generateContent",
    );
    expect(String(url)).not.toContain("secret");
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("secret");
    const body = JSON.parse(String(init?.body));
    expect(body.systemInstruction.parts[0].text).toBe("SYSTEM");
    expect(body.contents[0].parts[0].text).toBe("PROMPT");
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(
      body.generationConfig.responseJsonSchema.properties.level.enum,
    ).toEqual(["go", "avoid"]);
    expect(body.generationConfig.thinkingConfig).toEqual({
      thinkingLevel: "low",
    });
  });

  it("maps 429 to rate-limited and 403 to not-configured", async () => {
    const busy = createLlm({ GEMINI_API_KEY: "k" }, async () => json({}, 429));
    await expect(busy.generate(request)).rejects.toMatchObject({
      kind: "rate-limited",
    });
    const denied = createLlm({ GEMINI_API_KEY: "k" }, async () =>
      json({}, 403),
    );
    await expect(denied.generate(request)).rejects.toMatchObject({
      kind: "not-configured",
    });
  });

  it("rejects replies that break the schema", async () => {
    const llm = createLlm({ GEMINI_API_KEY: "k" }, async () =>
      geminiReply('{"tip":"x","level":"maybe"}'),
    );
    await expect(llm.generate(request)).rejects.toMatchObject({
      kind: "bad-response",
      message: expect.stringContaining("level"),
    });
  });

  it("reports blocked or empty answers", async () => {
    const llm = createLlm({ GEMINI_API_KEY: "k" }, async () =>
      json({ candidates: [{ finishReason: "SAFETY" }] }),
    );
    await expect(llm.generate(request)).rejects.toMatchObject({
      kind: "bad-response",
      message: "The AI gave no answer (SAFETY)",
    });
  });

  it("maps network failures to unavailable", async () => {
    const llm = createLlm({ GEMINI_API_KEY: "k" }, async () => {
      throw new TypeError("fetch failed");
    });
    await expect(llm.generate(request)).rejects.toMatchObject({
      kind: "unavailable",
    });
  });
});

describe("other providers share the same interface", () => {
  it("Anthropic: messages API with key header", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () =>
      json({ content: [{ type: "text", text: '{"tip":"t","level":"go"}' }] }),
    );
    const llm = createLlm(
      { LLM_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "a-key" },
      fetchFn,
    );
    await expect(llm.generate(request)).resolves.toEqual({
      tip: "t",
      level: "go",
    });
    const [url, init] = fetchFn.mock.calls[0];
    expect(String(url)).toBe("https://api.anthropic.com/v1/messages");
    expect(new Headers(init?.headers).get("x-api-key")).toBe("a-key");
    const body = JSON.parse(String(init?.body));
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.system).toContain("SYSTEM");
    expect(body.messages).toEqual([{ role: "user", content: "PROMPT" }]);
  });

  it.each([
    ["openai", "OPENAI_API_KEY", "https://api.openai.com/v1/chat/completions"],
    [
      "deepseek",
      "DEEPSEEK_API_KEY",
      "https://api.deepseek.com/chat/completions",
    ],
  ])(
    "%s: chat completions in JSON mode",
    async (provider, keyName, endpoint) => {
      const fetchFn = vi.fn<typeof fetch>(async () =>
        json({
          choices: [{ message: { content: '{"tip":"t","level":"go"}' } }],
        }),
      );
      const llm = createLlm(
        { LLM_PROVIDER: provider, LLM_MODEL: "m", [keyName]: "key" },
        fetchFn,
      );
      await expect(llm.generate(request)).resolves.toEqual({
        tip: "t",
        level: "go",
      });
      const [url, init] = fetchFn.mock.calls[0];
      expect(String(url)).toBe(endpoint);
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Bearer key",
      );
      const body = JSON.parse(String(init?.body));
      expect(body.response_format).toEqual({ type: "json_object" });
      expect(body.messages[0].role).toBe("system");
      expect(body.messages[1]).toEqual({ role: "user", content: "PROMPT" });
    },
  );
});

describe("helpers", () => {
  it("extracts JSON from fenced or chatty replies", () => {
    expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractJson('Sure! {"a":2} Hope this helps')).toEqual({ a: 2 });
    expect(() => extractJson("no json here")).toThrow(LlmError);
  });

  it("builds a JSON schema without $schema", () => {
    const js = toProviderJsonSchema(schema);
    expect(js.$schema).toBeUndefined();
    expect(js.type).toBe("object");
  });

  it("uses low thinking only where it is known to work", () => {
    expect(resolveThinking({}, "gemini", "gemini-flash-latest")).toBe("low");
    expect(resolveThinking({}, "gemini", "gemini-2.5-flash")).toBeUndefined();
    expect(resolveThinking({ LLM_THINKING: "high" }, "gemini", "x")).toBe(
      "high",
    );
    expect(
      resolveThinking({ LLM_THINKING: "high" }, "anthropic", "x"),
    ).toBeUndefined();
  });
});
