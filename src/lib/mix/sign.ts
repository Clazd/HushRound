/**
 * The server signs what its privacy check produced, so later requests can
 * only carry text that went through the check:
 * - the preview signature (bullets + tag + flags) lets "Use generic version"
 *   run without another AI call;
 * - the item signature (bullets + tag only) is what the final "I'm done"
 *   message carries into the pool.
 * Signatures cover content, session and round. They never involve the device
 * token, so they create no link to the device.
 */
import { hmacHex, safeEqual } from "../crypto/hash";
import type { PoolItem, Preview } from "../rewrite/types";
import { serverSecret } from "../secret";

const previewText = (p: Preview) =>
  JSON.stringify({ b: p.bullets, t: p.tag, f: p.flags.map((f) => [f.kind, f.phrase, f.reason, f.generic]) });
const itemText = (i: PoolItem) => JSON.stringify({ b: i.bullets, t: i.tag });

export function signPreview(sessionId: string, round: number, preview: Preview): string {
  return hmacHex(serverSecret(), `preview|${sessionId}|${round}|${previewText(preview)}`);
}

export function verifyPreview(sessionId: string, round: number, preview: Preview, sig: unknown): boolean {
  return typeof sig === "string" && safeEqual(signPreview(sessionId, round, preview), sig);
}

export function signItem(sessionId: string, round: number, item: PoolItem): string {
  return hmacHex(serverSecret(), `item|${sessionId}|${round}|${itemText(item)}`);
}

export function verifyItem(sessionId: string, round: number, item: PoolItem, sig: unknown): boolean {
  return typeof sig === "string" && safeEqual(signItem(sessionId, round, item), sig);
}
