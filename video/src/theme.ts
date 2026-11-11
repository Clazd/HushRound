import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

/** HushRound brand colours (same as the web app's Night theme). */
export const C = {
  navy: "#0B1430",
  round: "#1F2C52",
  surface: "#16213F",
  line: "#2C3A63",
  white: "#FFFFFF",
  text: "#EEF1FA",
  muted: "#A7B0CC",
  star: "#C9D3F2",
  amber: "#F5B544",
};

/** The app's typeface: built for legibility at a distance. */
export const FONT = "Atkinson Hyperlegible Next";

export const fontsReady = Promise.all(
  (["400", "700", "800"] as const).map((weight) =>
    loadFont({
      family: FONT,
      url: staticFile(`fonts/atkinson-hyperlegible-next-latin-${weight}-normal.woff2`),
      weight,
    }),
  ),
);

export const FPS = 30;
export const WIDTH = 1920;
export const HEIGHT = 1080;

/**
 * Scene lengths in frames. Retime here once the voiceover is in:
 * every scene and the music cue sheet read from this table.
 */
export const SCENES = {
  silence: 168, // 0.0 s  "Every class has that one question… the one nobody asks"
  seen: 138, //    5.6 s  "because asking means 30 heads turn around. At once"
  two: 192, //    10.2 s  "on one side, the class… the professor… a gap"
  voice: 231, //  16.6 s  "HushRound closes that gap… your name just disappears"
  logo: 129, //   24.3 s  "This is HushRound. Say it straight, stay unseen"
  live: 165, //   28.6 s  "During class… reaches the screen"
  after: 147, //  34.1 s  "After class, every comment appears at the same moment"
  present: 162, // 39.0 s "On presentation day… only the presenter sees the feedback"
  outro: 270, //  44.4 s  "honest feedback, from every seat. HushRound. Scan, speak, stay unseen"
} as const;

/** The voiceover starts this many frames into the video. */
export const VO_OFFSET = 30;

export const TOTAL = Object.values(SCENES).reduce((a, b) => a + b, 0);
