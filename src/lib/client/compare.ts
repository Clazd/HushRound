/**
 * F20 Section compare in the browser. Each professor's topics and secret
 * exponent stay on their own device; only blinded points go to the relay.
 */
import { blindTopics, newPsiSecret, type PsiMode, psiResult, reblind } from "../crypto/psi";
import { randomId } from "../crypto/random";
import type { CompareView } from "../compare/service";

export interface CompareLocal {
  role: "owner" | "guest";
  token: string;
  secret: string;
  /** My chosen topics, in the order of my blinded set. */
  chosen: string[];
}

export function prepareOwner(topics: string[], chosen: string[], mode: PsiMode) {
  const salt = randomId(16);
  const secret = newPsiSecret();
  return { secret, body: { topics, mode, salt, a1: blindTopics(salt, secret, chosen) } };
}

/** Invited professor: blind my set, and re-blind the creator's (shuffled in count mode). */
export function guestAnswer(view: CompareView, chosen: string[]) {
  const secret = newPsiSecret();
  const b1 = blindTopics(view.salt, secret, chosen);
  const a2 = reblind(secret, view.a1, view.mode === "count");
  if (!a2) throw new Error("The other side's data is malformed");
  return { secret, b1, a2 };
}

/** Creator: re-blind the guest's set for them (shuffled in count mode). */
export function ownerFinish(view: CompareView, local: CompareLocal): string[] {
  const b2 = reblind(local.secret, view.b1, view.mode === "count");
  if (!b2) throw new Error("The other side's data is malformed");
  return b2;
}

export type CompareOutcome = { count: number; items: string[] | null };

export function compareOutcome(view: CompareView, local: CompareLocal): CompareOutcome | null {
  if (local.role === "owner") {
    if (!view.a2 || !view.b1) return null;
    const theirs = reblind(local.secret, view.b1);
    return theirs ? psiResult(view.mode, local.chosen, view.a2, theirs) : null;
  }
  if (!view.b2 || !view.a2) return null;
  return psiResult(view.mode, local.chosen, view.b2, view.a2);
}
