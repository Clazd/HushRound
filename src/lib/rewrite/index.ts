/**
 * The single rewrite() entry point (§17 "one provider behind a single
 * rewrite() module"). Picks the provider, then enforces the standard format
 * on whatever comes back, retrying once if the output breaks the rules.
 */
import { CONFIG } from "../config";
import { AnthropicRewriter } from "./anthropic";
import { enforceStandardFormat } from "./format";
import { LocalRewriter } from "./local";
import { type Preview, type Rewriter, RewriteError } from "./types";

let cached: Rewriter | null = null;

export function getRewriter(): Rewriter {
  if (cached) return cached;
  const choice = process.env.HUSHROUND_AI_PROVIDER || (process.env.ANTHROPIC_API_KEY ? "anthropic" : "local");
  cached = choice === "anthropic" ? new AnthropicRewriter() : new LocalRewriter();
  return cached;
}

export function setRewriter(r: Rewriter | null) {
  cached = r;
}

export async function rewrite(text: string, prompt: string | null, rewriter: Rewriter = getRewriter()): Promise<Preview> {
  const input = text.trim();
  if (!input) throw new RewriteError("Write something first", "empty");
  if (input.length > CONFIG.maxInputChars) throw new RewriteError("That is too long", "invalid_output");
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await rewriter.rewrite(input, prompt);
      return enforceStandardFormat(raw, input);
    } catch (err) {
      lastError = err;
      if (err instanceof RewriteError && err.code !== "invalid_output") throw err;
    }
  }
  throw lastError instanceof RewriteError ? lastError : new RewriteError("Rewrite failed", "unavailable");
}

export { applyGeneric } from "./format";
export * from "./types";
