/**
 * The words the student phone and the projector show. The in-site demo
 * (src/demo) imports the same strings, so the demo and the real screens always
 * say the same thing.
 */
import { CONFIG } from "./config";

export const PHONE_TEXT = {
  questions: "Questions from the class",
  noVote: "No vote right now. New questions go in the next vote.",
  voteClock: (clock: string) => `Vote now: ${clock} left`,
  rule: (share: string) => `If ${share} the voters agree, it goes on the big screen. Otherwise it is deleted and nobody else sees it.`,
  ask: "Ask a question",
  checkPrivacy: "Check privacy",
  checking: "Checking privacy…",
  checkTitle: "Check your question",
  send: "Send",
  sendNote: `Questions wait and go to the class together when the professor starts a vote. A few are kept at random for the vote after, so nobody can tell which one is yours or when it was written. A vote needs at least ${CONFIG.mix.b}.`,
  sent: "It waits with the other questions and goes to the class with them in the next vote, or the one after if it is kept at random.",
  replaced: "Replaced with a generic version",
  footnote: "Your words are reworded so your writing style stays private.",
  onScreen: "On the big screen",
} as const;

export const BOARD_TEXT = {
  ask: { title: "Students are asking", sub: `Questions wait here, unseen. A vote needs at least ${CONFIG.mix.b}.` },
  askClosed: { title: "New questions stopped", sub: "Start a vote to go through the questions already asked." },
  vote: { title: "The class is voting", sub: "Same questions on every phone. No counts, so nobody can tell who agreed." },
  resultsTitle: (round: number) => `Round ${round} results`,
  resultsSub: (n: number, more: boolean) =>
    (n > 0 ? `${n} question${n === 1 ? "" : "s"} on the screen. ` : "No question had enough agreement this time. ") +
    (more ? "More approved questions wait for the next round." : "Everything else was deleted, unseen."),
  /** Heading of the list on the screen: only the last vote's approved questions. */
  onScreen: (round: number) => `Approved in round ${round}`,
  startVote: "Start vote",
  endVote: "End vote now",
  nextRound: "Next round",
} as const;
