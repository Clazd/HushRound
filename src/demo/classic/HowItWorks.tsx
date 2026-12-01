/**
 * The first version of the demo (static layout, a caption box per chapter),
 * kept so we can come back to it. Not used by the site: see ../HowItWorks.tsx.
 * To show it again, pass this component and ./timeline to the Player.
 */
import { AbsoluteFill, Sequence } from "remotion";
import { Ask, Decide, End, Join, Mix, Reword, type SceneProps, Screen, Vote } from "./scenes";
import { type ChapterId, TIMELINE } from "./timeline";

const SCENES: Record<ChapterId, (p: SceneProps) => React.ReactNode> = {
  join: Join,
  ask: Ask,
  reword: Reword,
  mix: Mix,
  vote: Vote,
  decide: Decide,
  screen: Screen,
  end: End,
};

export function HowItWorks(props: SceneProps) {
  return (
    <AbsoluteFill data-theme="day" className="bg-bg font-body text-fg">
      {TIMELINE.map((c) => {
        const Scene = SCENES[c.id];
        return (
          <Sequence key={c.id} from={c.from} durationInFrames={c.frames} name={c.title}>
            <Scene {...props} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
