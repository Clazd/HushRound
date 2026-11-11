/**
 * F20 Section compare: Diffie–Hellman private set intersection (§8.10, Topic 07).
 *
 * Each professor hashes their chosen topics to ristretto255 points and raises
 * them to a secret exponent. Exponentiation commutes, so H(x)^(ab) = H(x)^(ba):
 * after each side re-blinds the other's values, equal topics give equal
 * points, and nothing else can be compared. The server only relays points.
 *
 *   owner:  a1 = [H(x)^a]                       → server → guest
 *   guest:  b1 = [H(y)^b],  a2 = [v^b for v in a1] → server → owner
 *   owner:  b2 = [w^a for w in b1]              → server → guest
 *   owner learns which a2 entries are in b2' = {w^a : w ∈ b1}; guest compares b2 with a2.
 *
 * PSI-cardinality: each side shuffles what it returns, so the other side only
 * learns HOW MANY match, not which.
 */
import { utf8ToBytes } from "@noble/hashes/utils";
import { secureShuffle } from "../privacy/shuffle";
import { type GroupPoint, hashToGroup, ORDER, pointFromHex, randomScalar } from "./group";

export const PSI_MAX_ITEMS = 5;
export type PsiMode = "items" | "count";

export const normaliseTopic = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

export function newPsiSecret(): string {
  return randomScalar().toString(16);
}

const scalar = (hex: string) => {
  const s = BigInt(`0x${hex}`);
  if (s <= 0n || s >= ORDER) throw new RangeError("bad secret");
  return s;
};

/** `salt` is chosen per comparison, so points from one comparison mean nothing in another. */
function hashTopic(salt: string, topic: string): GroupPoint {
  return hashToGroup(utf8ToBytes(normaliseTopic(topic)), `hushround-psi-v1|${salt}`);
}

/** First blinding of one's own topics, in the given order. */
export function blindTopics(salt: string, secretHex: string, topics: string[]): string[] {
  const s = scalar(secretHex);
  return topics.map((t) => hashTopic(salt, t).multiply(s).toHex());
}

/** Re-blind the other side's points. Returns null if any value isn't a valid group element. */
export function reblind(secretHex: string, points: unknown, shuffle = false): string[] | null {
  if (!isPointList(points)) return null;
  const s = scalar(secretHex);
  const out: string[] = [];
  for (const h of points) {
    const p = pointFromHex(h);
    if (!p) return null;
    out.push(p.multiply(s).toHex());
  }
  return shuffle ? secureShuffle(out) : out;
}

export function isPointList(v: unknown, max = PSI_MAX_ITEMS): v is string[] {
  return Array.isArray(v) && v.length >= 1 && v.length <= max && v.every((x) => typeof x === "string" && /^[0-9a-f]{64}$/.test(x)) && new Set(v).size === v.length;
}

/**
 * Compare my double-blinded points with the other side's double-blinded
 * points. In items mode `mine` is in the order of `myTopics`, so the matches
 * can be named; in count mode only the number is meaningful.
 */
export function psiResult(mode: PsiMode, myTopics: string[], mineDouble: string[], theirsDouble: string[]): { count: number; items: string[] | null } {
  const theirs = new Set(theirsDouble);
  const hits = mineDouble.map((p) => theirs.has(p));
  const count = hits.filter(Boolean).length;
  return { count, items: mode === "items" ? myTopics.filter((_, i) => hits[i]) : null };
}
