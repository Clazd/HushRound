import { afterEach, describe, expect, it, vi } from "vitest";
import { aiProvider } from "@/lib/rewrite/ai-error";
import { AiRewriter } from "@/lib/rewrite/anthropic";
import { rewrite } from "@/lib/rewrite";
import { callOpenAiCompatible } from "@/lib/rewrite/openai-compatible";

const ENV = { HUSHROUND_AI_PROVIDER: "openai-compatible", HUSHROUND_AI_BASE_URL: "https://ai.example/v1/", HUSHROUND_AI_API_KEY: "k-123", HUSHROUND_AI_MODEL: "tiny-1" };
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const reply = (content: string, finish = "stop") =>
  new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }] }), { status: 200 });

describe("openai-compatible provider (any low-cost API)", () => {
  it("sends one chat-completions request and the output still goes through the format rules", async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
    expect(aiProvider()).toBe("openai-compatible");
    const fetchMock = vi.fn(async () => reply('```json\n{"bullets":["- the pace was too fast 😀"],"tag":"concern","flags":[]}\n```'));
    vi.stubGlobal("fetch", fetchMock);
    const out = await rewrite("the pace was way too fast honestly", "Any feedback?", new AiRewriter());
    expect(out).toEqual({ bullets: ["The pace was too fast."], tag: "concern", flags: [] });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ai.example/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer k-123");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("tiny-1");
    expect(body.max_tokens).toBe(1000);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[1].content).toContain("the pace was way too fast honestly");
  });

  it("maps failures to error kinds and never logs the text", async () => {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
    const logs: string[] = [];
    vi.spyOn(console, "warn").mockImplementation((m: string) => void logs.push(m));
    const opts = { system: "s", user: "SECRET-TEXT", schema: {}, maxTokens: 10 };
    await expect(callOpenAiCompatible({ ...opts, fetchImpl: async () => new Response("no", { status: 429 }) })).rejects.toMatchObject({ kind: "unavailable" });
    await expect(callOpenAiCompatible({ ...opts, fetchImpl: async () => reply("not json") })).rejects.toMatchObject({ kind: "invalid" });
    await expect(callOpenAiCompatible({ ...opts, fetchImpl: async () => reply("{}", "content_filter") })).rejects.toMatchObject({ kind: "refused" });
    await expect(callOpenAiCompatible({ ...opts, fetchImpl: async () => { throw new Error("SECRET-TEXT"); } })).rejects.toMatchObject({ kind: "unavailable" });
    expect(logs.join(" ")).not.toContain("SECRET-TEXT");
    vi.stubEnv("HUSHROUND_AI_API_KEY", "");
    await expect(callOpenAiCompatible(opts)).rejects.toMatchObject({ kind: "unavailable" });
  });
});
