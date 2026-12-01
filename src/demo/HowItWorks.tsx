/**
 * The whole demo as one Remotion composition: a slowly moving night
 * background, then the chapters one after another, each with a short voice
 * line (muted by default in the page). (The first, static version is kept in
 * ./classic.)
 */
import { AbsoluteFill, Html5Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Ask, Decide, End, Join, Mix, Reword, Round2, type SceneProps, Screen, Vote } from "./scenes";
import { type ChapterId, TIMELINE, VOICE_LEAD, voiceFrames } from "./timeline";

const SCENES: Record<ChapterId, (p: SceneProps) => React.ReactNode> = {
  join: Join,
  ask: Ask,
  reword: Reword,
  mix: Mix,
  vote: Vote,
  decide: Decide,
  screen: Screen,
  round2: Round2,
  end: End,
};

/** Two soft glows that drift, over a faint dot grid. */
export function Backdrop() {
  const f = useCurrentFrame();
  const a = { x: 28 + 10 * Math.sin(f / 90), y: 30 + 8 * Math.cos(f / 110) };
  const b = { x: 76 + 8 * Math.cos(f / 100), y: 72 + 10 * Math.sin(f / 80) };
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at ${a.x}% ${a.y}%, rgba(245,181,68,.16), transparent 42%), radial-gradient(circle at ${b.x}% ${b.y}%, rgba(96,128,255,.2), transparent 46%), #070D22`,
      }}
    >
      <AbsoluteFill style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.06) 1.5px, transparent 1.5px)", backgroundSize: "36px 36px" }} />
    </AbsoluteFill>
  );
}

export function HowItWorks(props: SceneProps) {
  return (
    <AbsoluteFill data-theme="night" className="overflow-hidden font-body text-fg">
      <Backdrop />
      {TIMELINE.map((c) => {
        const Scene = SCENES[c.id];
        return (
          <Sequence key={c.id} from={c.from} durationInFrames={c.frames} name={c.title}>
            <Scene {...props} />
          </Sequence>
        );
      })}
      {TIMELINE.filter((c) => voiceFrames(c.id) > 0).map((c) => (
        <Sequence key={c.id} from={c.from + VOICE_LEAD} durationInFrames={voiceFrames(c.id) + 1} name={`${c.title} voice`} layout="none">
          <Html5Audio src={staticFile(`audio/home/${c.id}.mp3`)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
