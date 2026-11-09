import { randomId } from "./crypto/random";

const g = globalThis as unknown as { __hushroundSecret?: string };

/**
 * Server secret for HMACs (preview signatures, bot-check challenges, join
 * codes). Must be set in production so several instances agree; in
 * development a random per-process secret is used.
 */
export function serverSecret(): string {
  const env = process.env.HUSHROUND_SECRET;
  if (env && env.length >= 16) return env;
  if (process.env.NODE_ENV === "production" && process.env.HUSHROUND_ALLOW_EPHEMERAL_SECRET !== "1") {
    throw new Error("HUSHROUND_SECRET must be set (at least 16 characters) in production");
  }
  g.__hushroundSecret ??= randomId(32);
  return g.__hushroundSecret;
}
