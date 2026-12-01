/**
 * The in-site "How it works" demo: one silent Remotion composition, played in
 * the page with @remotion/player. Chapters follow one question from a
 * student's phone to the professor's projector.
 */
export const FPS = 30;
export const WIDTH = 1600;
export const HEIGHT = 900;

export interface Chapter {
  id: string;
  /** Short name for the chapter buttons. */
  title: string;
  /** Which of the four home page steps this chapter belongs to (0-3), or null for the ending. */
  step: number | null;
  seconds: number;
}

export const CHAPTERS = [
  { id: "join", title: "Join", step: 0, seconds: 6 },
  { id: "ask", title: "Ask", step: 0, seconds: 8 },
  { id: "reword", title: "Reworded", step: 1, seconds: 10 },
  { id: "mix", title: "Mixed", step: 2, seconds: 11 },
  { id: "vote", title: "Vote", step: 2, seconds: 10 },
  { id: "decide", title: "Decision", step: 3, seconds: 9 },
  { id: "screen", title: "On the screen", step: 3, seconds: 9 },
  { id: "end", title: "End", step: null, seconds: 5 },
] as const satisfies readonly Chapter[];

export type ChapterId = (typeof CHAPTERS)[number]["id"];

/** First frame and length of every chapter. */
export const TIMELINE = (() => {
  let from = 0;
  return CHAPTERS.map((c) => {
    const frames = c.seconds * FPS;
    const t = { ...c, from, frames };
    from += frames;
    return t;
  });
})();

export const DURATION = TIMELINE.reduce((n, c) => n + c.frames, 0);

export function chapterAt(frame: number) {
  return TIMELINE.findLast((c) => frame >= c.from) ?? TIMELINE[0];
}

/** The example class. Sara's question is the one the demo follows. */
export const SARA_TYPED = "i was sick last week so im lost lol can u go over the proof on slide 12 again??";
export const SARA_BULLETS = ["Can you go over the proof on slide 12 again?", "I was sick last week, so I am lost."];
export const SARA_GENERIC = ["Can you go over the proof on slide 12 again?", "For personal reasons, I am lost."];
export const OTHERS = {
  kanon: "What is the difference between k-anonymity and l-diversity?",
  exam: "Will the exam cover differential privacy?",
  slides: "Can we get the slides before the lecture?",
};
export const JOIN_CODE = "K7P3QX";
