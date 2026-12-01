/**
 * Entry for rendering the team walkthrough to an MP4 (npm run video:team, see
 * scripts/render-team-video.mjs). Not part of the Next app: it registers the
 * same TeamDemo composition the /how/team Player shows, with the app's fonts
 * and Tailwind tokens, for the Remotion renderer.
 */
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/500.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "@fontsource/atkinson-hyperlegible-next/800.css";
import "@/app/globals.css";
import { useEffect, useState } from "react";
import { Composition, continueRender, delayRender, registerRoot } from "remotion";
import { TeamDemo } from "./TeamDemo";
import { FPS, HEIGHT, TEAM_DURATION, WIDTH } from "./timeline";

export const COMPOSITION_ID = "TeamWalkthrough";

const FONT = '"Atkinson Hyperlegible Next"';
const WEIGHTS = [400, 500, 700, 800];

/** The Player's props (SceneProps), as a type Remotion accepts for input props. */
type Props = { joinUrl: string; course: boolean };
const Walkthrough = (props: Props) => <TeamDemo {...props} />;

/** Hold the first screenshot until every weight of the app's font is loaded. */
function useFonts() {
  const [handle] = useState(() => delayRender("Loading Atkinson Hyperlegible Next"));
  useEffect(() => {
    Promise.all(WEIGHTS.map((w) => document.fonts.load(`${w} 16px ${FONT}`)))
      .then(() => document.fonts.ready)
      .catch((err: unknown) => console.error("Font loading failed", err))
      .finally(() => continueRender(handle));
  }, [handle]);
}

function RenderRoot() {
  useFonts();
  return (
    <Composition
      id={COMPOSITION_ID}
      component={Walkthrough}
      durationInFrames={TEAM_DURATION}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
      defaultProps={{ joinUrl: "https://hamsround.example/join", course: true }}
    />
  );
}

registerRoot(RenderRoot);
