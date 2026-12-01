import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import audio from "@/demo/audio.json";
import narration from "@/demo/narration.json";
import { DURATION, FPS, TIMELINE, VOICE_LEAD, voiceFrames } from "@/demo/timeline";

describe("home demo voice-over", () => {
  it("has a voice line for every chapter, joined into one track as long as the demo", () => {
    expect(narration.chapters.map((c) => c.id)).toEqual(TIMELINE.map((c) => c.id));
    for (const c of TIMELINE) expect(voiceFrames(c.id), c.id).toBeGreaterThan(0);
    expect(existsSync(join(process.cwd(), "public/audio/home/demo.mp3"))).toBe(true);
    expect(Math.abs(audio.track.seconds - DURATION / FPS)).toBeLessThan(0.2);
  });

  it("fits every line inside its chapter, so the pictures keep their timing", () => {
    for (const c of TIMELINE) expect(VOICE_LEAD + voiceFrames(c.id), c.id).toBeLessThanOrEqual(c.frames - 6);
  });
});
