/**
 * F21 Class Gate: the insult filter (class-gate.md §3). A question that
 * attacks a person is rejected at the privacy check: it is never pooled,
 * never shown, never stored; only its author is told, on their own phone.
 *
 * Rule-based and deliberately narrow, so ordinary questions pass ("is this a
 * stupid question?", "I feel dumb about recursion"):
 * - strong profanity and slurs are always rejected;
 * - insult words are rejected when aimed at someone ("you are useless", "the
 *   professor is an idiot", "stupid prof").
 * It runs on the original text AND on the rewritten text, whichever AI
 * provider is used. Limits: a word list misses creative abuse; that is stated
 * in the README.
 */
const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/3/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/(.)\1{2,}/g, "$1$1");

const ALWAYS = /\b(f+u+c+k+\w*|f\*+c?k\w*|sh[i1]t+\w*|bitch\w*|bastard\w*|cunt\w*|dick ?head\w*|asshole\w*|arsehole\w*|wanker\w*|retard\w*|slut\w*|whore\w*|stfu|wtf)\b/;
const INSULT = "(idiots?|stupid|dumb|morons?|useless|incompetent|clueless|pathetic|lazy|boring|trash|garbage|ugly|fat|annoying|worst|terrible|awful|jokes?|losers?|clowns?)";
const PERSON = "(you|u|he|she|they|him|her|them|prof|professor|teacher|lecturer|instructor|doctor|dr|sir|madam|ta|this guy|this girl|classmates?)";
const FILLER = "(so|such|a|an|the|really|very|total|totally|complete|completely|absolute|absolutely|just|literally|being|an absolute)";
/** "you are so useless", "the professor is an idiot", "you idiot" */
const AIMED = new RegExp(`\\b${PERSON}\\b('re|'s| is| are| r| was| were| be)?( ${FILLER})* ${INSULT}\\b`);
/** "useless teacher", "stupid prof" */
const LABEL = new RegExp(`\\b${INSULT} ${PERSON}\\b`);
const OTHER = new RegExp(`\\bshut up\\b|\\b(hate|despise) ${PERSON}\\b`);

export function isAbusive(text: string): boolean {
  const t = fold(text).replace(/[^a-z'* ]+/g, " ").replace(/\s+/g, " ");
  return ALWAYS.test(t) || AIMED.test(t) || LABEL.test(t) || OTHER.test(t);
}

export const ABUSE_MESSAGE = "This can't be posted. Please rephrase it as a question about the lecture.";
