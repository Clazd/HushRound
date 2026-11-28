/**
 * The server signs what its privacy check produced, so later requests can
 * only carry text that went through the check:
 * - the preview signature (bullets + tag + flags) lets "Use generic version"
 *   run without another AI call;
 * - the item signature (bullets + tag only) is what "Send to the pool"
 *   carries, so only checked questions enter the pool.
 * Signatures cover content and session. They never involve the device
 * token, so they create no link to the device.
 */
import { hmacHex, safeEqual } from "../crypto/hash";
import type { PoolItem, Preview } from "../rewrite/types";
import { serverSecret } from "../secret";

const previewText = (p: Preview) =>
  JSON.stringify({ b: p.bullets, t: p.tag, f: p.flags.map((f) => [f.kind, f.phrase, f.reason, f.generic]) });
const itemText = (i: PoolItem) => JSON.stringify({ b: i.bullets, t: i.tag });

export function signPreview(sessionId: string, preview: Preview): string {
  return hmacHex(serverSecret(), `preview|${sessionId}|${previewText(preview)}`);
}

export function verifyPreview(sessionId: string, preview: Preview, sig: unknown): boolean {
  return typeof sig === "string" && safeEqual(signPreview(sessionId, preview), sig);
}

export function signItem(sessionId: string, item: PoolItem): string {
  return hmacHex(serverSecret(), `item|${sessionId}|${itemText(item)}`);
}

export function verifyItem(sessionId: string, item: PoolItem, sig: unknown): boolean {
  return typeof sig === "string" && safeEqual(signItem(sessionId, item), sig);
}
