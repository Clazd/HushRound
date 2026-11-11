import React from "react";
import { Audio } from "@remotion/media";
import { AbsoluteFill, Series, interpolate, staticFile } from "remotion";
import { LogoReveal, Outro } from "./scenes/Brand";
import { AfterClass, LiveQuestions, Presentations } from "./scenes/Modes";
import { Seen, Silence } from "./scenes/Opening";
import { TwoPeople } from "./scenes/Gap";
import { TheVoice } from "./scenes/Voice";
import { SCENES, TOTAL, VO_OFFSET } from "./theme";

/** Where the voice ends (50.7 s of speech). */
const VO_END = VO_OFFSET + Math.round(50.7 * 30);

export type DemoProps = { withVoiceover: boolean };

/** The HushRound demo: the logo tells the story. */
export const Demo: React.FC<DemoProps> = ({ withVoiceover }) => (
  <AbsoluteFill>
    <Series>
      <Series.Sequence name="1 Silence" durationInFrames={SCENES.silence}>
        <Silence />
      </Series.Sequence>
      <Series.Sequence name="2 Seen" durationInFrames={SCENES.seen}>
        <Seen />
      </Series.Sequence>
      <Series.Sequence name="3 Two people" durationInFrames={SCENES.two}>
        <TwoPeople />
      </Series.Sequence>
      <Series.Sequence name="4 The voice" durationInFrames={SCENES.voice}>
        <TheVoice />
      </Series.Sequence>
      <Series.Sequence name="5 Logo" durationInFrames={SCENES.logo}>
        <LogoReveal />
      </Series.Sequence>
      <Series.Sequence name="6a Live questions" durationInFrames={SCENES.live}>
        <LiveQuestions />
      </Series.Sequence>
      <Series.Sequence name="6b After class" durationInFrames={SCENES.after}>
        <AfterClass />
      </Series.Sequence>
      <Series.Sequence name="6c Presentations" durationInFrames={SCENES.present}>
        <Presentations />
      </Series.Sequence>
      <Series.Sequence name="7 Outro" durationInFrames={SCENES.outro}>
        <Outro />
      </Series.Sequence>
    </Series>
    {/* Original score, made for this video (scripts/make-music.py, then ffmpeg to mp3). Ducks under the voiceover. */}
    <Audio
      src={staticFile("music.mp3")}
      volume={(f) =>
        withVoiceover
          ? // Full before the first word, under the voice while it speaks, back up for the last chime.
            interpolate(f, [0, 12, VO_OFFSET - 6, VO_OFFSET + 6, VO_END, VO_END + 12, TOTAL - 24, TOTAL], [0, 0.85, 0.85, 0.28, 0.28, 0.75, 0.75, 0], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            })
          : 0.9 * interpolate(f, [0, 20, TOTAL - 40, TOTAL], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
      }
    />
    {/* Effects (fly-in, heads turning, dives…), kept apart so they are not ducked. */}
    <Audio src={staticFile("sfx.mp3")} volume={0.8} />
    {withVoiceover && <Audio src={staticFile("voiceover.mp3")} from={VO_OFFSET} />}
  </AbsoluteFill>
);
