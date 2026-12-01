/**
 * The long team walkthrough (/how/team): the class demo's 8 chapters with
 * their technique labels, plus an intro and four deep dives, each with a
 * voice-over. A chapter lasts as long as its scene or its narration, whichever
 * is longer; a scene shorter than its voice plays in slow motion to fill it.
 */
import { CHAPTERS, FPS, HEIGHT as SCENE_HEIGHT, WIDTH } from "../timeline";
import audio from "./audio.json";
import narration from "./narration.json";

export { FPS, WIDTH, SCENE_HEIGHT };
/** The scenes keep their 1600 × 900 frame; the subtitles get a strip below. */
export const SUB_HEIGHT = 110;
export const HEIGHT = SCENE_HEIGHT + SUB_HEIGHT;

/** The voice starts this long into each chapter, and the chapter ends this long after it. */
const LEAD = 0.5;
const TAIL = 1.0;

const AUDIO = audio as Record<string, { seconds: number; hash: string } | undefined>;
const STORY: Record<string, number> = Object.fromEntries(CHAPTERS.map((c) => [c.id, c.seconds]));

export type TeamKind = "story" | "explain" | "end";
export interface TeamChapter {
  id: string;
  title: string;
  kind: TeamKind;
  /** The narration as written (with [delivery tags]), or "" for the end. */
  text: string;
  /** Scene length in frames (story chapters); it is stretched over the chapter. */
  sceneFrames: number;
  /** When the voice starts, in frames from the chapter start, and its length (0 without audio). */
  audioFrom: number;
  audioFrames: number;
  from: number;
  frames: number;
}

/** Without a generated MP3 (npm run narrate), assume about 150 words a minute. */
const estimate = (text: string) => text.replace(/\[[^\]]*\]/g, "").split(/\s+/).length / 2.5;

export const TEAM_TIMELINE: TeamChapter[] = (() => {
  let from = 0;
  const list = [...narration.chapters, { id: "end", title: "End", text: "" }];
  return list.map((c) => {
    const kind: TeamKind = c.id === "end" ? "end" : c.id in STORY ? "story" : "explain";
    const voice = c.text ? (AUDIO[c.id]?.seconds ?? estimate(c.text)) : 0;
    const scene = kind === "story" ? STORY[c.id] : kind === "end" ? STORY.end : 0;
    const seconds = Math.max(scene, voice ? voice + LEAD + TAIL : 0);
    const frames = Math.ceil(seconds * FPS);
    const t: TeamChapter = {
      id: c.id,
      title: c.title,
      kind,
      text: c.text,
      sceneFrames: Math.round(scene * FPS),
      audioFrom: Math.round(LEAD * FPS),
      audioFrames: Math.round(voice * FPS),
      from,
      frames,
    };
    from += frames;
    return t;
  });
})();

export const TEAM_DURATION = TEAM_TIMELINE.reduce((n, c) => n + c.frames, 0);

export function teamChapterAt(frame: number) {
  return TEAM_TIMELINE.findLast((c) => frame >= c.from) ?? TEAM_TIMELINE[0];
}

/** True when the MP3 for this chapter has been generated. */
export const hasAudio = (id: string) => Boolean(AUDIO[id]);

/** Subtitle lines: the narration without delivery tags, cut into sentences. */
export function subtitleLines(text: string): string[] {
  return text
    .replace(/\[[^\]]*\]\s*/g, "")
    .split(/(?<=[.?!:])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean);
}
