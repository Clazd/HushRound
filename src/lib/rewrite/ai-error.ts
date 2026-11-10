export class AiCallError extends Error {
  constructor(readonly kind: "unavailable" | "refused" | "invalid") {
    super(kind);
  }
}

export type AiProvider = "anthropic" | "openai-compatible" | "local";

/** Which AI backend to use. "local" is the rule-based fallback with no network call. */
export function aiProvider(): AiProvider {
  const choice = process.env.HUSHROUND_AI_PROVIDER;
  if (choice === "anthropic" || choice === "openai-compatible" || choice === "local") return choice;
  return process.env.ANTHROPIC_API_KEY ? "anthropic" : "local";
}
