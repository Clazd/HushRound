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
  silence: 7 * FPS,
  seen: 6 * FPS,
  two: 8 * FPS,
  voice: 10 * FPS,
  logo: 7 * FPS,
  live: 7 * FPS,
  after: 7 * FPS,
  present: 7 * FPS,
  outro: 9 * FPS,
} as const;

export const TOTAL = Object.values(SCENES).reduce((a, b) => a + b, 0);
