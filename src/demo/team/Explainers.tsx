/**
 * The team walkthrough's own chapters: the problem at the start, and the deep
 * dives the class demo leaves out. Each has a title, points that come in as
 * the voice reaches them (`at` = share of the chapter), and one small picture.
 */
import { Ban, GraduationCap, Hash, Hourglass, Megaphone, Merge, Monitor, Presentation, Scale, Server, Users } from "lucide-react";
import type { ReactNode } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { appear, clamp, easeInOut, easeOut } from "../parts";
import { TEAM_TIMELINE } from "./timeline";

interface Point {
  at: number;
  lead: string;
  text: string;
}

/** 0 → 1 over the chapter, so timings follow the narration's length. */
function useShare() {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return { frame, share: frame / Math.max(1, durationInFrames), total: durationInFrames };
}

function Layout({ kicker, title, points, children }: { kicker: string; title: ReactNode; points: Point[]; children: ReactNode }) {
  const { frame, total } = useShare();
  const { fps } = useVideoConfig();
  const head = spring({ frame: frame - 2, fps, config: { damping: 16 } });
  return (
    <div className="absolute inset-0 text-fg">
      <div className="absolute" style={{ left: 80, top: 64, width: 720 }}>
        <p className="font-heading text-xl font-bold tracking-wide text-accent" style={{ opacity: Math.min(1, head) }}>
          {kicker}
        </p>
        <h2 className="mt-2 font-heading text-[58px] font-extrabold leading-[1.05]" style={appear(Math.min(1, head), 30)}>
          {title}
        </h2>
      </div>
      <ul className="absolute space-y-4" style={{ left: 80, top: 290, width: 700 }}>
        {points.map((p) => {
          const s = spring({ frame: frame - Math.round(p.at * total), fps, config: { damping: 16 } });
          return (
            <li key={p.lead} className="rounded-2xl bg-surface/80 px-6 py-4 text-[25px] leading-snug shadow-lg" style={appear(Math.min(1, s), 26)}>
              <span className="font-bold text-accent">{p.lead}</span> <span className="text-fg-muted">{p.text}</span>
            </li>
          );
        })}
      </ul>
      <div className="absolute" style={{ left: 860, top: 120, width: 660, height: 700 }}>
        {children}
      </div>
    </div>
  );
}

const Card = ({ children, className = "", style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) => (
  <div className={`absolute rounded-2xl border-2 border-line-strong bg-surface p-5 text-[22px] leading-snug shadow-xl ${className}`} style={style}>
    {children}
  </div>
);

// ---------------------------------------------------------------- intro

export function Intro() {
  const { frame, total } = useShare();
  const { fps } = useVideoConfig();
  const who = [
    { icon: GraduationCap, name: "The professor", text: "Watches the room and the projector. Can join as a student.", at: 0.55 },
    { icon: Users, name: "Classmates", text: "See the phones around them. Know who's in the class.", at: 0.63 },
    { icon: Server, name: "The server", text: "Honest-but-curious: runs the mix, trusted not to cheat.", at: 0.71 },
  ];
  return (
    <Layout
      kicker="Before we start · the team walkthrough"
      title={
        <>
          Hide <span className="text-accent">who asked</span>, not just the name
        </>
      }
      points={[
        { at: 0.18, lead: "The problem:", text: "students stay quiet when the person who grades them could judge the question." },
        { at: 0.32, lead: "What leaks:", text: "who stopped typing, writing style, a counter that jumps when one person votes." },
        { at: 0.82, lead: "Our goal:", text: "no question linked to its author; no single vote learned from the screen." },
      ]}
    >
      <p className="mb-4 text-2xl font-bold text-fg-muted" style={{ opacity: interpolate(frame, [0.5 * total, 0.55 * total], [0, 1], clamp) }}>
        The adversary
      </p>
      {who.map((w, i) => {
        const s = spring({ frame: frame - Math.round(w.at * total), fps, config: { damping: 15 } });
        const Icon = w.icon;
        return (
          <Card key={w.name} className="flex items-start gap-5" style={{ left: 0, top: 60 + i * 190, width: 640, ...appear(Math.min(1, s), 40) }}>
            <span className="grid size-16 shrink-0 place-items-center rounded-full bg-accent/20 text-accent">
              <Icon aria-hidden className="size-8" />
            </span>
            <span>
              <span className="block font-heading text-[28px] font-bold">{w.name}</span>
              <span className="text-fg-muted">{w.text}</span>
            </span>
          </Card>
        );
      })}
    </Layout>
  );
}

// ---------------------------------------------------------------- merge

const SIMILAR = ["Can you explain slide 23?", "I didn't get slide 23 at all", "What does slide 23 mean?"];

export function MergeScene() {
  const { frame, total } = useShare();
  const { fps } = useVideoConfig();
  const join = interpolate(frame, [0.32 * total, 0.46 * total], [0, 1], { ...clamp, easing: easeInOut });
  const badge = spring({ frame: frame - Math.round(0.68 * total), fps, config: { damping: 14 } });
  return (
    <Layout
      kicker="Deep dive 2 · combining similar questions"
      title={
        <>
          Same question? <span className="text-accent">One card.</span>
        </>
      }
      points={[
        { at: 0.2, lead: "At Start vote:", text: "the AI groups questions that mean the same, from the reworded text only." },
        { at: 0.45, lead: "No AI key:", text: "only exact repeats are merged. Repeats of an on-screen question are dropped." },
        { at: 0.68, lead: "Counts askers:", text: "one card from 3 students meets the “at least 3” rule on its own." },
      ]}
    >
      <p className="mb-4 flex items-center gap-3 text-2xl font-bold text-fg-muted">
        <Merge aria-hidden className="size-7 text-accent" /> In the pool, before the vote
      </p>
      {SIMILAR.map((q, i) => {
        const y = 70 + i * 150;
        const keep = i === 0;
        return (
          <Card
            key={q}
            className={keep && join > 0.95 ? "border-accent" : ""}
            style={{
              left: 0,
              width: 560,
              top: y + (230 - y) * join,
              opacity: keep ? 1 : 1 - join,
              transform: `scale(${keep ? 1 + 0.06 * join : 1 - 0.2 * join})`,
              zIndex: keep ? 2 : 1,
            }}
          >
            {q}
          </Card>
        );
      })}
      <span
        className="absolute rounded-full bg-accent px-4 py-1.5 text-xl font-bold text-on-accent"
        style={{ left: 380, top: 168, zIndex: 3, opacity: Math.min(1, badge), transform: `scale(${0.7 + 0.3 * Math.min(1, badge)})` }}
      >
        3 askers · server only
      </span>
      <p className="absolute text-xl text-fg-muted" style={{ left: 0, top: 420, width: 600, opacity: Math.min(1, badge) }}>
        The number of askers is never shown, on any screen.
      </p>
    </Layout>
  );
}

// ---------------------------------------------------------------- per round

export function PerRoundScene() {
  const { frame, total } = useShare();
  const split = interpolate(frame, [0.42 * total, 0.58 * total], [0, 1], { ...clamp, easing: easeInOut });
  const choice = interpolate(frame, [0.12 * total, 0.2 * total], [0, 1], clamp);
  const cards = Array.from({ length: 7 }, (_, i) => i);
  // A random-looking split: these two wait for the next round.
  const waits = new Set([2, 5]);
  return (
    <Layout
      kicker="Deep dive 3 · questions on the screen per round"
      title={
        <>
          The professor picks <span className="text-accent">how many</span>
        </>
      }
      points={[
        { at: 0.12, lead: "Setup:", text: "3, 5 or 8 per round. 5 is already picked." },
        { at: 0.4, lead: "More approved?", text: "a random few go up now; the rest wait and come first next round, with no new vote." },
        { at: 0.72, lead: "No extra ε:", text: "choosing among approved questions is post-processing. Leftovers are deleted at the end." },
      ]}
    >
      <div className="flex gap-3" style={{ opacity: choice }}>
        {[3, 5, 8].map((n) => (
          <span key={n} className={`rounded-xl border-2 px-5 py-2 text-xl font-bold ${n === 5 ? "border-accent bg-accent text-on-accent" : "border-line-strong text-fg-muted"}`}>
            {n} questions
          </span>
        ))}
      </div>
      <p className="absolute text-xl font-bold text-fg-muted" style={{ left: 0, top: 100 }}>
        7 approved this round
      </p>
      <div className="absolute flex items-center gap-2 text-xl font-bold text-accent" style={{ left: 0, top: 300, opacity: split }}>
        <Monitor aria-hidden className="size-6" /> On the screen now
      </div>
      <div className="absolute flex items-center gap-2 text-xl font-bold text-fg-muted" style={{ left: 0, top: 520, opacity: split }}>
        <Hourglass aria-hidden className="size-6" /> First in the next round
      </div>
      {cards.map((i) => {
        const w = waits.has(i);
        const rank = w ? [...waits].indexOf(i) : cards.filter((c) => !waits.has(c) && c < i).length;
        const from = { x: i * 88, y: 150 };
        const to = w ? { x: rank * 120, y: 570 } : { x: rank * 120, y: 350 };
        return (
          <div
            key={i}
            className={`absolute grid h-[120px] w-[104px] place-items-center rounded-xl border-2 font-heading text-3xl font-bold shadow-lg ${
              w && split > 0.5 ? "border-dashed border-line-strong bg-surface text-fg-muted" : "border-accent/70 bg-surface text-fg"
            }`}
            style={{ left: from.x + (to.x - from.x) * split, top: from.y + (to.y - from.y) * split }}
          >
            Q{i + 1}
          </div>
        );
      })}
    </Layout>
  );
}

// ---------------------------------------------------------------- timing from the narration

/** Share of the chapter at which the voice says `phrase` (by its place in the text). */
function cue(id: string, phrase: string) {
  const c = TEAM_TIMELINE.find((t) => t.id === id);
  if (!c) return 0;
  const text = c.text.replace(/\[[^\]]*\]\s*/g, "");
  const i = Math.max(0, text.indexOf(phrase));
  return (c.audioFrom + (i / text.length) * c.audioFrames) / c.frames;
}

// ---------------------------------------------------------------- the numbers

const NUMBERS = [
  { phrase: "Epsilon equals one", value: "ε = 1", text: "One student changes the chance of any outcome by at most ×e ≈ 2.7." },
  { phrase: "Sensitivity is one", value: "Δ = 1", text: "One student changes the approval number by at most 1." },
  { phrase: "k equals five", value: "k = 5", text: "At least 5 voters, checked inside the noisy test." },
  { phrase: "Tau is", value: "τ ≈ ½", text: "Share of voters that must agree (or ⅓, picked at setup)." },
  { phrase: "b equals three", value: "b = 3", text: "A vote starts only with 3 or more askers: never alone." },
  { phrase: "Twenty-five percent", value: "25%", text: "Chance a question waits a round, so votes mix rounds." },
  { phrase: "Then ninety seconds", value: "90 s · 30 s", text: "One vote · the join code changes." },
  { phrase: "three, five or eight", value: "3 / 5 / 8", text: "Questions on the screen per round. All data gone within 24 h." },
  { phrase: "And the results", value: "0.12 · 92%", text: "Link chance (40 students) · right approvals (30 voters, 80% agree)." },
];

export function NumbersScene() {
  const frame = useCurrentFrame();
  const { fps, durationInFrames: total } = useVideoConfig();
  const head = spring({ frame: frame - 2, fps, config: { damping: 16 } });
  return (
    <div className="absolute inset-0 text-fg">
      <div className="absolute" style={{ left: 80, top: 56, width: 1440 }}>
        <p className="font-heading text-xl font-bold tracking-wide text-accent" style={{ opacity: Math.min(1, head) }}>
          Deep dive 1 · the numbers
        </p>
        <h2 className="mt-2 font-heading text-[54px] font-extrabold leading-[1.05]" style={appear(Math.min(1, head), 30)}>
          Every value, and what it <span className="text-accent">means</span>
        </h2>
      </div>
      {NUMBERS.map((n, i) => {
        const s = spring({ frame: frame - Math.round(cue("numbers", n.phrase) * total), fps, config: { damping: 16 } });
        return (
          <div
            key={n.value}
            className="absolute w-[460px] rounded-2xl bg-surface/85 px-6 py-5 shadow-lg"
            style={{ left: 80 + (i % 3) * 490, top: 215 + Math.floor(i / 3) * 200, height: 178, ...appear(Math.min(1, s), 26) }}
          >
            <p className="font-heading text-[44px] font-extrabold leading-none text-accent">{n.value}</p>
            <p className="mt-3 text-[22px] leading-snug text-fg-muted">{n.text}</p>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- budget

export function BudgetScene() {
  const { frame, total } = useShare();
  const { fps } = useVideoConfig();
  const blocks = ["~N joined", "approval", "approval", "approval", "approval", "approval"];
  const noCap = spring({ frame: frame - Math.round(cue("budget", "So a session") * total), fps, config: { damping: 15 } });
  const menu = spring({ frame: frame - Math.round(cue("budget", "Instead, the total") * total), fps, config: { damping: 15 } });
  return (
    <Layout
      kicker="Deep dive 4 · the privacy budget"
      title={
        <>
          Every decision costs <span className="text-accent">ε = 1</span>
        </>
      }
      points={[
        { at: cue("budget", "The approximately"), lead: "Parallel composition:", text: "“~N joined” costs ε once; each phone is in one time window." },
        { at: cue("budget", "Each approval"), lead: "Sequential composition:", text: "each approval adds ε = 1 to the session's total." },
        { at: cue("budget", "no cap per session"), lead: "No cap per session:", text: "a new session would reset it, and a cap across sessions would link students." },
      ]}
    >
      <p className="mb-6 text-2xl font-bold text-fg-muted">The session’s ε, one block at a time</p>
      <div className="absolute flex items-end gap-3" style={{ left: 0, top: 80, height: 380 }}>
        {blocks.map((b, i) => {
          const at = i === 0 ? cue("budget", "The approximately") : cue("budget", "Each approval") + (i - 1) * 0.035;
          const s = spring({ frame: frame - Math.round(at * total), fps, config: { damping: 14 } });
          return (
            <div key={i} className="flex flex-col items-center gap-2" style={{ opacity: Math.min(1, s), transform: `translateY(${(1 - Math.min(1, s)) * 40}px)` }}>
              <div className={`grid w-[92px] place-items-center rounded-xl font-heading text-2xl font-bold ${i === 0 ? "bg-fg-muted/40 text-fg" : "bg-accent text-on-accent"}`} style={{ height: 90 + i * 48 }}>
                {i + 1}
              </div>
              <span className="w-[92px] text-center text-base text-fg-muted">{b}</span>
            </div>
          );
        })}
      </div>
      <p className="absolute text-2xl font-bold" style={{ left: 0, top: 500, ...appear(Math.min(1, noCap), 20) }}>
        5 approvals + “~N joined” = <span className="text-accent">ε = 6</span> in total
      </p>
      <Card style={{ left: 0, top: 570, width: 600, ...appear(Math.min(1, menu), 30) }}>
        <span className="block font-bold">Host menu → Privacy details</span>
        <span className="text-fg-muted">“This session has used ε = 6 in total.” Shown to the professor, never hidden.</span>
      </Card>
    </Layout>
  );
}

// ---------------------------------------------------------------- limits

const TIPS = [
  { icon: Megaphone, text: "Say the limits yourself, before the doctor asks." },
  { icon: Hash, text: "One sentence, then the number." },
  { icon: Scale, text: "Name the trade-off: privacy, accuracy, waiting." },
  { icon: Ban, text: "Never “impossible to identify”: say “much harder”." },
];

export function LimitsScene() {
  const { frame, total } = useShare();
  const { fps } = useVideoConfig();
  const tipsAt = cue("limits", "Say them yourself");
  return (
    <Layout
      kicker="Deep dive 5 · the limits"
      title={
        <>
          Know the <span className="text-accent">limits</span>
        </>
      }
      points={[
        { at: cue("limits", "One: we assume"), lead: "Honest server:", text: "it sees phone and text while rewording (and an AI provider, if set). Fix: independent mix servers or a TEE." },
        { at: cue("limits", "Two: quiet"), lead: "Quiet classes wait:", text: "a vote needs 3 askers." },
        { at: cue("limits", "Three: small"), lead: "Small classes are noisy:", text: "about 1 clear decision in 10 wrong with 20 voters." },
        { at: cue("limits", "Four: fake"), lead: "Fake phones:", text: "g phones for one person weaken ε to g·ε." },
        { at: cue("limits", "Five: rewording"), lead: "Style isn’t erased:", text: "the writer is still found 61% of the time (95% before)." },
      ]}
    >
      <p
        className="mb-4 flex items-center gap-3 text-2xl font-bold text-fg-muted"
        style={{ opacity: interpolate(frame, [tipsAt * total, tipsAt * total + 12], [0, 1], clamp) }}
      >
        <Presentation aria-hidden className="size-7 text-accent" /> In the presentation
      </p>
      {TIPS.map((t, i) => {
        const s = spring({ frame: frame - Math.round(tipsAt * total) - 8 - i * 10, fps, config: { damping: 16 } });
        const Icon = t.icon;
        return (
          <Card key={t.text} className="flex items-center gap-5" style={{ left: 0, top: 60 + i * 150, width: 640, ...appear(Math.min(1, s), 24) }}>
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent/20 text-accent">
              <Icon aria-hidden className="size-7" />
            </span>
            <span className="text-[24px] font-semibold">{t.text}</span>
          </Card>
        );
      })}
    </Layout>
  );
}

// ---------------------------------------------------------------- likely questions

const QA = [
  { at: 0.09, q: "Why not just encrypt the questions?", a: "The class has to read them. We hide who sent them, and when." },
  { at: 0.22, q: "What does ε = 1 mean?", a: "One student's vote changes any outcome's chance by at most ×2.7." },
  { at: 0.36, q: "Why Sparse Vector, not plain Laplace?", a: "All the “no” answers share one ε: we pay only per approval." },
  { at: 0.5, q: "Why at least 3 askers?", a: "So a question never goes out alone." },
  { at: 0.58, q: "Why no cap on ε?", a: "A new session resets it; a cap across sessions links students." },
  { at: 0.7, q: "What if the server is malicious?", a: "Out of scope. Fix: independent mix servers, or a TEE." },
];

export function QAScene() {
  const { frame, total } = useShare();
  const { fps } = useVideoConfig();
  const head = spring({ frame: frame - 2, fps, config: { damping: 16 } });
  const tip = spring({ frame: frame - Math.round(0.84 * total), fps, config: { damping: 16 } });
  return (
    <div className="absolute inset-0 text-fg">
      <div className="absolute" style={{ left: 80, top: 56, width: 1440 }}>
        <p className="font-heading text-xl font-bold tracking-wide text-accent" style={{ opacity: Math.min(1, head) }}>
          Before the presentation · likely questions
        </p>
        <h2 className="mt-2 font-heading text-[54px] font-extrabold leading-[1.05]" style={appear(Math.min(1, head), 30)}>
          What the doctor may <span className="text-accent">ask</span>
        </h2>
      </div>
      {QA.map((item, i) => {
        const s = spring({ frame: frame - Math.round(item.at * total), fps, config: { damping: 16 } });
        return (
          <div
            key={item.q}
            className="absolute w-[700px] rounded-2xl bg-surface/85 px-7 py-5 shadow-lg"
            style={{ left: 80 + (i % 2) * 740, top: 230 + Math.floor(i / 2) * 170, ...appear(Math.min(1, s), 26) }}
          >
            <p className="font-heading text-[27px] font-bold leading-snug">
              <span className="text-accent">Q{i + 1}.</span> {item.q}
            </p>
            <p className="mt-2 text-[23px] leading-snug text-fg-muted">{item.a}</p>
          </div>
        );
      })}
      <p className="absolute text-[24px] text-fg-muted" style={{ left: 80, top: 760, ...appear(Math.min(1, tip), 20) }}>
        One or two sentences, then the numbers. More in <span className="font-bold text-fg">HamsRound-likely-questions.pdf</span>
      </p>
    </div>
  );
}

/** Easing re-exported for the composition's fades. */
export { easeOut };
