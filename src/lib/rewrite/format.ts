/**
 * F2 standard comment format, enforced on whatever the rewriter returns:
 * 1–3 short bullet points of up to ~20 words, neutral standard English,
 * shortened or restructured but never expanded. Plus a deterministic scrub of
 * direct identifiers as defence in depth behind the AI rules.
 */
import { CONFIG } from "../config";
import { type Flag, type Preview, PreviewSchema, RewriteError } from "./types";

export const wordCount = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;

/** Patterns that are always direct identifiers, whatever the AI did. */
const DIRECT_IDENTIFIERS: { re: RegExp; label: string }[] = [
  { re: /\b[\w.+-]+@[\w-]+(\.[\w-]+)+\b/g, label: "an email address" },
  { re: /\bhttps?:\/\/\S+|\bwww\.\S+/gi, label: "a link" },
  { re: /(^|\s)@[A-Za-z0-9_]{2,}\b/g, label: "a handle" },
  { re: /\b[A-Za-z]{0,3}-?\d{5,}\b/g, label: "an ID number" },
  { re: /\+?\d[\d\s().-]{7,}\d/g, label: "a phone number" },
];

export function scrubDirectIdentifiers(text: string): { text: string; removed: { phrase: string; label: string }[] } {
  const removed: { phrase: string; label: string }[] = [];
  let out = text;
  for (const { re, label } of DIRECT_IDENTIFIERS) {
    out = out.replace(re, (m, lead?: string) => {
      const lead2 = typeof lead === "string" && /^\s?$/.test(lead) ? lead : "";
      removed.push({ phrase: m.trim(), label });
      return `${lead2}[removed]`;
    });
  }
  return { text: out, removed };
}

export function cleanBullet(raw: string): string {
  let s = raw
    .replace(EMOJI, "")
    .replace(/^\s*(?:[-*•–]|\d+[.)])\s*/, "")
    .replace(/\s+/g, " ")
    .replace(/([!?.])\1+/g, "$1")
    .trim();
  if (!s) return s;
  s = s[0].toUpperCase() + s.slice(1);
  if (!/[.?!]$/.test(s)) s += ".";
  return s;
}

/**
 * Validate and normalise a rewriter's output. Throws RewriteError when the
 * output breaks the format or grows beyond the input (rule: never expand).
 */
export function enforceStandardFormat(candidate: unknown, originalText: string): Preview {
  const parsed = PreviewSchema.safeParse(candidate);
  if (!parsed.success) throw new RewriteError("Rewrite did not match the standard format", "invalid_output");

  const removedFlags: Flag[] = [];
  const bullets = parsed.data.bullets
    .map((b) => {
      const scrub = scrubDirectIdentifiers(b);
      for (const r of scrub.removed) {
        removedFlags.push({ kind: "removed", phrase: r.phrase, reason: `Removed ${r.label}`, generic: "" });
      }
      return cleanBullet(scrub.text);
    })
    .filter((b) => b.length > 1)
    .slice(0, CONFIG.format.maxBullets);

  if (bullets.length === 0) throw new RewriteError("Nothing left after rewriting", "empty");
  for (const b of bullets) {
    if (wordCount(b) > CONFIG.format.hardWordsPerBullet || b.length > 240) {
      throw new RewriteError("A point is longer than the standard format allows", "invalid_output");
    }
  }
  const inWords = wordCount(originalText);
  const outWords = bullets.reduce((n, b) => n + wordCount(b), 0);
  if (outWords > Math.ceil(inWords * 1.25) + 6) {
    throw new RewriteError("Rewrite added content", "invalid_output");
  }

  const joined = bullets.join(" ").toLowerCase();
  const flags: Flag[] = [];
  for (const f of parsed.data.flags) {
    if (f.kind === "quasi") {
      // A quasi-identifier flag is only useful if the phrase is still shown.
      if (!f.phrase.trim() || !joined.includes(f.phrase.toLowerCase().trim())) continue;
      flags.push({ ...f, phrase: f.phrase.trim(), generic: f.generic.trim() || "for personal reasons" });
    } else {
      flags.push({ ...f, generic: "" });
    }
  }
  flags.push(...removedFlags);

  return { bullets, tag: parsed.data.tag, flags: flags.slice(0, 8) };
}

/** Apply one quasi-identifier flag's generic wording (the "Use generic version" button). */
export function applyGeneric(preview: Preview, flagIndex: number): Preview {
  const flag = preview.flags[flagIndex];
  if (!flag || flag.kind !== "quasi") throw new RewriteError("No such flag", "invalid_output");
  const re = new RegExp(flag.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const bullets = preview.bullets.map((b) => cleanBullet(b.replace(re, flag.generic)));
  return { ...preview, bullets, flags: preview.flags.filter((_, i) => i !== flagIndex) };
}
