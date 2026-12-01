/**
 * The long team walkthrough as one Remotion composition: the class demo's
 * scenes (with their technique labels) and the deep dives, each with its
 * voice-over and subtitles. A scene shorter than its voice plays in slow
 * motion to fill it.
 */
import { AbsoluteFill, Freeze, Html5Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Backdrop } from "../HowItWorks";
import { Ask, Decide, End, Join, Mix, Reword, Round2, type SceneProps, Screen, Vote } from "../scenes";
import { BudgetScene, Intro, LimitsScene, MergeScene, NumbersScene, PerRoundScene, QAScene } from "./Explainers";
import { hasAudio, SCENE_HEIGHT, SUB_HEIGHT, subtitleLines, TEAM_TIMELINE, type TeamChapter } from "./timeline";

const SCENES: Record<string, (p: SceneProps) => React.ReactNode> = {
  intro: Intro,
  join: Join,
  ask: Ask,
  reword: Reword,
  mix: Mix,
  vote: Vote,
  decide: Decide,
  screen: Screen,
  round2: Round2,
  numbers: NumbersScene,
  merge: MergeScene,
  perround: PerRoundScene,
  budget: BudgetScene,
  limits: LimitsScene,
  qa: QAScene,
  end: End,
};

/** Half a second on the scene's last frame before the next chapter. */
const END_HOLD = 15;

/**
 * Plays the scene slower so it lasts as long as its narration, instead of
 * stopping and holding a still frame. Remotion takes fractional frames, so
 * the slow motion stays smooth.
 */
function Stretched({ c, children }: { c: TeamChapter; children: React.ReactNode }) {
  const frame = useCurrentFrame();
  if (c.kind !== "story" || c.sceneFrames >= c.frames) return <>{children}</>;
  const playFrames = Math.max(c.sceneFrames, c.frames - END_HOLD);
  const at = Math.min(c.sceneFrames - 1, (frame * (c.sceneFrames - 1)) / (playFrames - 1));
  return <Freeze frame={at}>{children}</Freeze>;
}

/** The sentence being spoken, timed by its share of the narration's characters. */
function Subtitle({ c }: { c: TeamChapter }) {
  const frame = useCurrentFrame() - c.audioFrom;
  const lines = subtitleLines(c.text);
  if (!lines.length || frame < 0 || frame >= c.audioFrames) return null;
  const total = lines.reduce((n, l) => n + l.length, 0);
  let at = 0;
  const line =
    lines.find((l) => {
      at += (l.length / total) * c.audioFrames;
      return frame < at;
    }) ?? lines[lines.length - 1];
  return (
    <p className="mx-auto max-w-[1400px] text-center text-[30px] font-semibold leading-snug text-fg" data-testid="team-subtitle">
      {line}
    </p>
  );
}

export function TeamDemo(props: SceneProps) {
  return (
    <AbsoluteFill data-theme="night" className="overflow-hidden font-body text-fg">
      <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: SCENE_HEIGHT }}>
        <Backdrop />
        {TEAM_TIMELINE.map((c) => {
          const Scene = SCENES[c.id];
          return (
            <Sequence key={c.id} from={c.from} durationInFrames={c.frames} name={c.title}>
              <Stretched c={c}>
                <Scene {...props} />
              </Stretched>
            </Sequence>
          );
        })}
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-center bg-black px-10" style={{ height: SUB_HEIGHT }}>
        {TEAM_TIMELINE.map((c) => (
          <Sequence key={c.id} from={c.from} durationInFrames={c.frames} name={`${c.title} subtitle`} layout="none">
            <Subtitle c={c} />
          </Sequence>
        ))}
      </div>
      {TEAM_TIMELINE.filter((c) => hasAudio(c.id)).map((c) => (
        <Sequence key={c.id} from={c.from + c.audioFrom} durationInFrames={c.audioFrames + 1} name={`${c.title} voice`} layout="none">
          <Html5Audio src={staticFile(`audio/team/${c.id}.mp3`)} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
