/**
 * F20 Section compare: the relay (§8.10). No accounts: one professor creates
 * a compare link, the other opens it. The protocol runs in both browsers; the
 * server only stores and forwards blinded points, then forgets everything
 * after 24 h or when either side deletes it.
 *
 * Limits enforced here (§8.10): at most 5 items per side, and each side sees
 * the other's set size. One guest per link.
 */
import { CONFIG } from "../config";
import { safeEqual, sha256Hex } from "../crypto/hash";
import { isPointList, type PsiMode, PSI_MAX_ITEMS } from "../crypto/psi";
import { randomId } from "../crypto/random";
import { getStore, type Store, withLock } from "../store";

export class CompareError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export interface CompareDoc {
  id: string;
  createdAt: number;
  expiresAt: number;
  topics: string[];
  mode: PsiMode;
  /** Hash-to-curve domain for this comparison, chosen by the creator's browser. */
  salt: string;
  ownerHash: string;
  joinHash: string | null;
  guestHash: string | null;
  a1: string[];
  b1: string[] | null;
  a2: string[] | null;
  b2: string[] | null;
}

const key = (id: string) => `cmp:${id}`;
const exp = (d: CompareDoc) => Math.floor(d.expiresAt / 1000);
const hash = (t: string) => sha256Hex(`compare|${t}`);

export function normaliseTopics(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") continue;
    const t = raw.replace(/\s+/g, " ").trim().slice(0, 80);
    if (t && !seen.has(t.toLowerCase())) {
      seen.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out.length >= 2 && out.length <= 60 ? out : null;
}

export async function createCompare(
  input: { topics?: unknown; mode?: unknown; a1?: unknown; salt?: unknown },
  now = Date.now(),
  store: Store = getStore(),
): Promise<{ id: string; ownerToken: string; joinToken: string }> {
  const topics = normaliseTopics(input.topics);
  if (!topics) throw new CompareError("List between 2 and 60 topics", 400);
  if (!isPointList(input.a1)) throw new CompareError(`Pick between 1 and ${PSI_MAX_ITEMS} topics`, 400);
  if (typeof input.salt !== "string" || !/^[A-Za-z0-9_-]{16,44}$/.test(input.salt)) throw new CompareError("Malformed request", 400);
  const id = randomId(12);
  const ownerToken = randomId(24);
  const joinToken = randomId(24);
  const doc: CompareDoc = {
    id,
    createdAt: now,
    expiresAt: now + CONFIG.sessionTtlSec * 1000,
    topics,
    mode: input.mode === "count" ? "count" : "items",
    salt: input.salt,
    ownerHash: hash(ownerToken),
    joinHash: hash(joinToken),
    guestHash: null,
    a1: input.a1,
    b1: null,
    a2: null,
    b2: null,
  };
  await store.set(key(id), JSON.stringify(doc), exp(doc), { nx: true });
  return { id, ownerToken, joinToken };
}

async function load(store: Store, id: string): Promise<CompareDoc | null> {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  const raw = await store.get(key(id));
  return raw ? (JSON.parse(raw) as CompareDoc) : null;
}

type Role = "owner" | "guest" | "invitee";

function roleOf(doc: CompareDoc, token: unknown): Role | null {
  if (typeof token !== "string" || token.length < 20 || token.length > 64) return null;
  const h = hash(token);
  if (safeEqual(h, doc.ownerHash)) return "owner";
  if (doc.guestHash && safeEqual(h, doc.guestHash)) return "guest";
  if (doc.joinHash && safeEqual(h, doc.joinHash)) return "invitee";
  return null;
}

export interface CompareView {
  id: string;
  role: Role;
  topics: string[];
  mode: PsiMode;
  salt: string;
  /** Set sizes are visible to both sides by design (§8.10). */
  ownerSize: number;
  guestSize: number | null;
  a1: string[];
  b1: string[] | null;
  a2: string[] | null;
  b2: string[] | null;
  expiresAt: number;
}

export async function viewCompare(id: string, token: unknown, store: Store = getStore()): Promise<CompareView> {
  const doc = await load(store, id);
  if (!doc) throw new CompareError("This compare link has expired", 404);
  const role = roleOf(doc, token);
  if (!role) throw new CompareError("Not allowed", 403);
  return {
    id: doc.id,
    role,
    topics: doc.topics,
    mode: doc.mode,
    salt: doc.salt,
    ownerSize: doc.a1.length,
    guestSize: doc.b1?.length ?? null,
    a1: doc.a1,
    b1: doc.b1,
    a2: doc.a2,
    b2: doc.b2,
    expiresAt: doc.expiresAt,
  };
}

/** The invitee answers once: its own blinded set and the owner's set re-blinded. The join token is then spent. */
export async function joinCompare(id: string, token: unknown, b1: unknown, a2: unknown, store: Store = getStore()): Promise<{ guestToken: string }> {
  return withLock(store, key(id), async () => {
    const doc = await load(store, id);
    if (!doc) throw new CompareError("This compare link has expired", 404);
    if (roleOf(doc, token) !== "invitee") throw new CompareError("This link was already used", 403);
    if (!isPointList(b1)) throw new CompareError(`Pick between 1 and ${PSI_MAX_ITEMS} topics`, 400);
    if (!isPointList(a2) || a2.length !== doc.a1.length) throw new CompareError("Malformed answer", 400);
    const guestToken = randomId(24);
    doc.b1 = b1;
    doc.a2 = a2;
    doc.joinHash = null;
    doc.guestHash = hash(guestToken);
    await store.set(key(id), JSON.stringify(doc), exp(doc));
    return { guestToken };
  });
}

/** The owner returns the guest's set re-blinded, once. */
export async function finishCompare(id: string, token: unknown, b2: unknown, store: Store = getStore()): Promise<void> {
  await withLock(store, key(id), async () => {
    const doc = await load(store, id);
    if (!doc) throw new CompareError("This compare link has expired", 404);
    if (roleOf(doc, token) !== "owner") throw new CompareError("Not allowed", 403);
    if (!doc.b1 || doc.b2) throw new CompareError("Nothing to do", 409);
    if (!isPointList(b2) || b2.length !== doc.b1.length) throw new CompareError("Malformed answer", 400);
    doc.b2 = b2;
    await store.set(key(id), JSON.stringify(doc), exp(doc));
  });
}

export async function deleteCompare(id: string, token: unknown, store: Store = getStore()): Promise<void> {
  const doc = await load(store, id);
  if (!doc) return;
  const role = roleOf(doc, token);
  if (role !== "owner" && role !== "guest") throw new CompareError("Not allowed", 403);
  await store.delPrefix(key(id));
}
