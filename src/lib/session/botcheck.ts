/**
 * Bot check for session creation and joining (§7), with no third-party
 * script: a signed, expiring, single-use proof-of-work challenge.
 */
import { CONFIG } from "../config";
import { hmacHex, safeEqual, sha256Hex } from "../crypto/hash";
import { checkPow } from "../crypto/pow";
import { randomId } from "../crypto/random";
import { serverSecret } from "../secret";
import { getStore, type Store } from "../store";
import { K } from "./model";

export type Purpose = "create" | "join";

export interface Challenge {
  challenge: string;
  bits: number;
}

export function issueChallenge(purpose: Purpose, now = Date.now()): Challenge {
  const bits = CONFIG.powBits[purpose];
  const exp = Math.floor(now / 1000) + CONFIG.powChallengeTtlSec;
  const body = `${randomId(12)}.${purpose}.${bits}.${exp}`;
  return { challenge: `${body}.${hmacHex(serverSecret(), `pow|${body}`)}`, bits };
}

export async function verifyChallenge(
  purpose: Purpose,
  challenge: unknown,
  nonce: unknown,
  now = Date.now(),
  store: Store = getStore(),
): Promise<boolean> {
  if (typeof challenge !== "string" || challenge.length > 200 || typeof nonce !== "number") return false;
  const parts = challenge.split(".");
  if (parts.length !== 5) return false;
  const [rand, p, bitsStr, expStr, mac] = parts;
  const body = `${rand}.${p}.${bitsStr}.${expStr}`;
  if (!safeEqual(hmacHex(serverSecret(), `pow|${body}`), mac)) return false;
  if (p !== purpose) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < now / 1000) return false;
  const bits = Number(bitsStr);
  if (bits < CONFIG.powBits[purpose]) return false;
  if (!checkPow(challenge, nonce, bits)) return false;
  // Single use.
  return store.set(K.powUsed(sha256Hex(challenge)), "1", exp + 1, { nx: true });
}
