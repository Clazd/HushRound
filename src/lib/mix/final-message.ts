/**
 * F3 "Everyone taps I'm done". Every device sends exactly one final message
 * per round, real or dummy, and both are the same size byte for byte:
 * JSON + 0x00 + random padding, to FINAL_PAYLOAD_BYTES, base64url-encoded.
 * Shared by the browser (encode) and the server (decode).
 */
import { CONFIG } from "../config";
import { fromBase64Url, randomBytes, toBase64Url } from "../crypto/random";
import { z } from "zod";
import { type PoolItem, TAGS } from "../rewrite/types";

const ItemSchema = z.object({
  bullets: z.array(z.string().min(1).max(240)).min(1).max(CONFIG.format.maxBullets),
  tag: z.enum(TAGS),
});

export const FINAL_PAYLOAD_BYTES = CONFIG.finalPayloadBytes;
/** Base64url length of the payload; every request body has exactly this payload. */
export const FINAL_PAYLOAD_CHARS = Math.ceil((FINAL_PAYLOAD_BYTES * 4) / 3);

/**
 * A real message can carry a signed comment, a context-question answer (F14)
 * and rubric ratings (F12), each optional.
 */
export type FinalInner =
  | { v: 1; kind: "real"; item?: PoolItem; sig?: string; group?: number; ratings?: number[] }
  | { v: 1; kind: "dummy" };

export class PayloadTooLarge extends Error {}

export function encodeFinalPayload(inner: FinalInner, rand: (n: number) => Uint8Array = randomBytes): string {
  const json = new TextEncoder().encode(JSON.stringify(inner));
  if (json.length + 1 > FINAL_PAYLOAD_BYTES) throw new PayloadTooLarge("final message too large");
  const buf = rand(FINAL_PAYLOAD_BYTES);
  buf.set(json, 0);
  buf[json.length] = 0;
  return toBase64Url(buf);
}

export function decodeFinalPayload(payload: unknown): FinalInner | null {
  if (typeof payload !== "string" || payload.length !== FINAL_PAYLOAD_CHARS) return null;
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(payload);
  } catch {
    return null;
  }
  if (bytes.length !== FINAL_PAYLOAD_BYTES) return null;
  const end = bytes.indexOf(0);
  if (end <= 0) return null;
  try {
    const obj = JSON.parse(new TextDecoder().decode(bytes.subarray(0, end)));
    if (obj?.v !== 1) return null;
    if (obj.kind === "dummy") return { v: 1, kind: "dummy" };
    if (obj.kind === "real") {
      const out: FinalInner = { v: 1, kind: "real" };
      const item = ItemSchema.safeParse(obj.item);
      if (item.success && typeof obj.sig === "string") {
        out.item = item.data;
        out.sig = obj.sig;
      }
      if (Number.isInteger(obj.group) && obj.group >= 0 && obj.group < CONFIG.breakdown.maxOptions) out.group = obj.group;
      if (Array.isArray(obj.ratings) && obj.ratings.length === CONFIG.rubric.length && obj.ratings.every((r: unknown) => Number.isFinite(r))) {
        // Clamp to 1–5: the sensitivity of the rubric sums depends on it.
        out.ratings = obj.ratings.map((r: number) => Math.min(5, Math.max(1, Math.round(r))));
      }
      return out;
    }
  } catch {
    /* fall through */
  }
  return null;
}

/** The full request body for POST /api/sessions/:id/done. Same shape for everyone. */
export function buildDoneBody(round: number, inner: FinalInner): string {
  return JSON.stringify({ round, payload: encodeFinalPayload(inner) });
}
