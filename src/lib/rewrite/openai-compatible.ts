/**
 * Generic provider for any API that speaks the OpenAI "chat completions"
 * format (most low-cost providers do). Configured only by environment:
 *
 *   HUSHROUND_AI_PROVIDER=openai-compatible
 *   HUSHROUND_AI_BASE_URL=https://.../v1
 *   HUSHROUND_AI_API_KEY=...
 *   HUSHROUND_AI_MODEL=...
 *
 * JSON mode is requested and the schema is given in the prompt; whatever
 * comes back is validated by the caller. Nothing about the request is logged.
 */
import { AiCallError } from "./ai-error";

export interface OpenAiCompatibleOptions {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  fetchImpl?: typeof fetch;
}

export async function callOpenAiCompatible(opts: OpenAiCompatibleOptions): Promise<unknown> {
  const base = (process.env.HUSHROUND_AI_BASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.HUSHROUND_AI_API_KEY ?? "";
  const model = process.env.HUSHROUND_AI_MODEL ?? "";
  if (!base || !key || !model) {
    console.warn("[ai] openai-compatible provider needs HUSHROUND_AI_BASE_URL, HUSHROUND_AI_API_KEY and HUSHROUND_AI_MODEL");
    throw new AiCallError("unavailable");
  }
  const system = `${opts.system}\n\nReply with one JSON object only, matching this JSON Schema:\n${JSON.stringify(opts.schema)}`;
  let res: Response;
  try {
    res = await (opts.fetchImpl ?? fetch)(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        max_tokens: opts.maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: opts.user },
        ],
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    console.warn("[ai] provider call failed: network");
    throw new AiCallError("unavailable");
  }
  if (!res.ok) {
    console.warn(`[ai] provider call failed: api_${res.status}`);
    throw new AiCallError("unavailable");
  }
  try {
    const data = (await res.json()) as { choices?: { message?: { content?: string; refusal?: string | null }; finish_reason?: string }[] };
    const choice = data.choices?.[0];
    if (choice?.message?.refusal || choice?.finish_reason === "content_filter") throw new AiCallError("refused");
    if (choice?.finish_reason === "length") throw new AiCallError("invalid");
    const text = (choice?.message?.content ?? "").trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    return JSON.parse(text);
  } catch (err) {
    if (err instanceof AiCallError) throw err;
    throw new AiCallError("invalid");
  }
}
