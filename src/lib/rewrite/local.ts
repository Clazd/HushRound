/**
 * Rule-based rewriter. Used when no AI provider is configured (development,
 * tests, offline demos). It follows the same rules as the AI prompt as far
 * as simple rules can: strip style quasi-identifiers (slang, emoji, caps,
 * repeated letters), suppress direct identifiers, flag content
 * quasi-identifiers, keep the point and its severity, and fit the standard
 * format. It is weaker than the AI at normalising style; §13 measures that.
 */
import { CONFIG } from "../config";
import { cleanBullet, wordCount } from "./format";
import type { Flag, Preview, Rewriter, Tag } from "./types";

const SLANG: [RegExp, string][] = [
  [/\bu\b/gi, "you"],
  [/\bur\b/gi, "your"],
  [/\br\b/gi, "are"],
  [/\bpls\b|\bplz\b/gi, "please"],
  [/\bthx\b|\bty\b/gi, "thanks"],
  [/\bgonna\b/gi, "going to"],
  [/\bwanna\b/gi, "want to"],
  [/\bgotta\b/gi, "have to"],
  [/\bkinda\b/gi, "somewhat"],
  [/\bsorta\b/gi, "somewhat"],
  [/\bidk\b/gi, "I do not know"],
  [/\bimo\b|\bimho\b/gi, "I think"],
  [/\btbh\b|\bngl\b|\bfr\b|\blowkey\b|\bhighkey\b/gi, ""],
  [/\blol\b|\blmao\b|\brofl\b|\bxd\b|\bhaha+\b|\bomg\b/gi, ""],
  [/\bcuz\b|\bcos\b|\bcause\b/gi, "because"],
  [/\bb4\b/gi, "before"],
  [/\bw\/o\b/gi, "without"],
  [/\bw\/\b/gi, "with"],
  [/\bprof\b/gi, "professor"],
  [/\bsmth\b|\bsth\b/gi, "something"],
  [/\bdunno\b/gi, "do not know"],
  [/\by'all\b|\byall\b/gi, "you all"],
  [/\bain't\b/gi, "is not"],
  [/\bthru\b/gi, "through"],
  [/\bnvm\b/gi, ""],
  [/\bbtw\b/gi, ""],
  [/\bsuper\b/gi, "very"],
];

const FILLERS = /\b(really|just|like,|basically|literally|honestly|actually|totally|so,|well,|um+|uh+)\s*/gi;

const ACRONYMS = new Set(["PDF", "API", "SQL", "DP", "AI", "TA", "HTML", "CSS", "ID", "OK", "PC", "IT", "UI", "UX", "PSI", "MPC", "HE", "GPU", "CPU", "Q&A"]);

const NAME_STOPWORDS = new Set([
  "I", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "January", "February", "March",
  "April", "May", "June", "July", "August", "September", "October", "November", "December", "English", "Professor",
  "The", "This", "That", "It", "Also", "But", "And", "Slide", "Slides", "Example", "Lab", "Chapter", "Part", "Section",
  "Python", "Java", "Excel", "Moodle", "Canvas", "Zoom",
]);

type QuasiRule = { re: RegExp; reason: string; generic: string };

/** Content quasi-identifiers (§8.2): flagged and offered a generic wording, never silently deleted. */
const QUASI_RULES: QuasiRule[] = [
  {
    re: /\bI (?:was|got|have been|had been) (?:sick|ill|in (?:the )?hospital|away|out)(?: (?:last|this) (?:week|month|monday|tuesday|wednesday|thursday|friday))?/gi,
    reason: "Mentions your absence",
    generic: "for personal reasons",
  },
  {
    re: /\b(?:as )?the only (?:one|person|student|girl|boy|woman|man)(?: who [a-z' ]{1,40}?)?(?=[,.;!?]|$)/gi,
    reason: "Says you are the only one",
    generic: "as one of the students",
  },
  {
    re: /\bI missed (?:the |last |this )?(?:lab|lecture|class|session|tutorial|seminar)(?:es|s)?(?: (?:last|this) (?:week|time))?/gi,
    reason: "Mentions a session you missed",
    generic: "when I could not attend",
  },
  {
    re: /\bmy (?:mom|mum|dad|mother|father|parents?|job|work shifts?|kids?|child|children|wife|husband|partner|visa|disability)\b/gi,
    reason: "Mentions your personal situation",
    generic: "my personal circumstances",
  },
  {
    re: /\bI(?:'m| am) (?:an? |the )?(?:exchange|international|part-time|transfer|mature|erasmus|visiting|first-year|last-year) student\b/gi,
    reason: "Says what kind of student you are",
    generic: "as a student",
  },
  {
    re: /\bI (?:sit|sat) (?:in|at) the (?:front|back|middle)(?: row| left| right)*/gi,
    reason: "Says where you sit",
    generic: "from where I sit",
  },
  {
    re: /\bmy (?:presentation|project|essay|thesis|question) (?:on|about) [a-z0-9' -]{2,40}?(?=[,.;!?]|$)/gi,
    reason: "Names your own work",
    generic: "my work",
  },
  {
    re: /\bI asked (?:you|the professor|a question) (?:about|on|after|in) [a-z0-9' -]{2,40}?(?=[,.;!?]|$)/gi,
    reason: "Refers to a question you asked",
    generic: "a question I had",
  },
];

/** Direct identifiers suppressed outright (§8.2). */
function suppressNames(text: string, removed: Flag[]): string {
  let out = text;
  out = out.replace(/\b(?:[Mm]y name is|I am|I'm|[Tt]his is|[Ii]t's) ([A-Z][a-z]+(?: [A-Z][a-z]+)?)(?=[\s,.!?]|$)/g, (m, name: string) => {
    if (NAME_STOPWORDS.has(name.split(" ")[0])) return m;
    removed.push({ kind: "removed", phrase: name, reason: "Removed a name", generic: "" });
    return "";
  });
  out = out.replace(/\b(group|team)\s+(?:[A-Z][a-z]*|\d{1,3}|[A-Z])\b/gi, (m) => {
    removed.push({ kind: "removed", phrase: m, reason: "Removed a group name", generic: "" });
    return "my group";
  });
  out = out.replace(
    /\b(with|and|like|from|to|told|asked|than|by|helped|unlike) ([A-Z][a-z]{2,}(?: [A-Z][a-z]{2,})?)\b/g,
    (m, lead: string, name: string) => {
      if (NAME_STOPWORDS.has(name.split(" ")[0])) return m;
      removed.push({ kind: "removed", phrase: name, reason: "Removed a name", generic: "" });
      return `${lead} a classmate`;
    },
  );
  out = out.replace(/\b([A-Z][a-z]{2,}) and I\b/g, (m, name: string) => {
    if (NAME_STOPWORDS.has(name)) return m;
    removed.push({ kind: "removed", phrase: name, reason: "Removed a name", generic: "" });
    return "A classmate and I";
  });
  return out;
}

export function normaliseStyle(text: string): string {
  let s = text
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, " ")
    .replace(/[:;=]-?[()DPp/\\|]+/g, " ") // ascii emoticons
    .replace(/<3/g, " ");
  // Shouting: lowercase all-caps words except known acronyms.
  s = s.replace(/\b[A-Z]{2,}\b/g, (w) => (ACRONYMS.has(w) ? w : w.toLowerCase()));
  // Stretched words: "soooo" → "so", "pleaseee" → "please".
  s = s.replace(/([a-z])\1{2,}/gi, "$1");
  for (const [re, rep] of SLANG) s = s.replace(re, rep);
  s = s.replace(FILLERS, "");
  s = s.replace(/\bi\b/g, "I").replace(/\bim\b/gi, "I'm").replace(/\bdont\b/gi, "don't").replace(/\bdidnt\b/gi, "didn't");
  s = s.replace(/\bcant\b/gi, "can't").replace(/\bwont\b/gi, "won't").replace(/\bisnt\b/gi, "isn't");
  s = s.replace(/\s+([,.!?;])/g, "$1").replace(/([!?.,]){2,}/g, "$1");
  return s.replace(/\s+/g, " ").trim();
}

const LEX = {
  question: /\?|^(?:can|could|would|will|is|are|do|does|did|why|how|what|when|where|which|who)\b/i,
  confusion:
    /\b(confus\w*|lost|don't understand|didn't understand|do not understand|did not understand|didn't get|did not get|don't get|unclear|no idea|hard to follow|couldn't follow|could not follow|went over my head|makes no sense|did not make sense|didn't make sense)\b/i,
  suggestion:
    /\b(should|could you|can you|please|suggest|would be (?:better|nice|great|helpful)|it would help|maybe (?:add|use|go|explain|show|slow)|instead|more examples|next time|wish)\b/i,
  praise:
    /\b(great|good|excellent|loved?|like[ds]?|helpful|clear|enjoy\w*|amazing|awesome|best|thanks?|thank you|well explained|interesting|fun|nice|useful|perfect)\b/i,
  concern:
    /\b(bad|worst|boring|terrible|awful|hate[ds]?|useless|annoying|frustrat\w*|too (?:slow|fast|long|much|little|hard|quiet|loud)|didn't work|did not work|not helpful|unhelpful|waste|rushed|messy|disorganized|can't hear|cannot hear|hard to read|unfair|stressful|didn't like|did not like|not good)\b/i,
};

export function classify(text: string): Tag {
  const t = text.toLowerCase();
  const trimmed = text.trim();
  const praise = LEX.praise.test(t) && !/\bnot (?:great|good|helpful|clear|useful)\b/.test(t);
  const concern = LEX.concern.test(t);
  const asks = /\?\s*$/.test(trimmed) && LEX.question.test(trimmed);
  if (LEX.confusion.test(t)) return "confusion";
  if (praise && concern) return "mixed";
  if (concern) return "concern";
  if (asks) return "question";
  if (LEX.suggestion.test(t)) return "suggestion";
  if (praise) return "praise";
  if (/\?/.test(trimmed)) return "question";
  return "concern";
}

function trimWords(s: string, max: number): string {
  const words = s.split(/\s+/);
  return words.length <= max ? s : words.slice(0, max).join(" ").replace(/[,;:]$/, "");
}

/** Split into at most 3 points of at most ~20 words, never adding words. */
export function toBullets(text: string): string[] {
  const sentences = text
    .split(/(?<=[.!?;])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => wordCount(s.replace(/[^\p{L}\p{N}]+/gu, " ")) > 0);
  const max = CONFIG.format.maxBullets;
  const target = CONFIG.format.targetWordsPerBullet;
  const groups: string[] = [];
  if (sentences.length <= max) {
    groups.push(...sentences);
  } else {
    // Pack sentences into `max` groups of roughly equal length.
    const per = Math.ceil(sentences.length / max);
    for (let i = 0; i < sentences.length; i += per) groups.push(sentences.slice(i, i + per).join(" "));
  }
  return groups.map((g) => cleanBullet(trimWords(g, target))).filter((b) => b.length > 1);
}

export class LocalRewriter implements Rewriter {
  readonly name = "local";

  async rewrite(text: string): Promise<Preview> {
    const removed: Flag[] = [];
    let s = normaliseStyle(text);
    s = suppressNames(s, removed);
    s = s.replace(/\s+/g, " ").replace(/^\s*[,.;]\s*/, "").trim();

    const tag = classify(s);
    const bullets = toBullets(s);

    const joined = bullets.join(" ");
    const flags: Flag[] = [];
    for (const rule of QUASI_RULES) {
      rule.re.lastIndex = 0;
      for (const m of joined.matchAll(rule.re)) {
        const phrase = m[0].trim();
        if (phrase && !flags.some((f) => f.phrase.toLowerCase() === phrase.toLowerCase())) {
          flags.push({ kind: "quasi", phrase, reason: rule.reason, generic: rule.generic });
        }
      }
    }
    return { bullets: bullets.length ? bullets : ["(empty)"], tag, flags: [...flags, ...removed] };
  }
}
