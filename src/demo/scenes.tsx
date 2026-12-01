/**
 * The demo's chapters. Each one has a "world" (Sara's phone big on the left,
 * the projector or the server smaller on the right) that the camera zooms
 * into, and a short headline on the right. Frame numbers are relative to the
 * chapter.
 */
import { Check, Dices, Loader2, Lock, Play, Send, Trash2 } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FlagBanner } from "@/components/ui";
import { LogoMark } from "@/components/Logo";
import {
  appear,
  Btn,
  clamp,
  easeInOut,
  easeOut,
  Headline,
  Phone,
  PHONE,
  PhoneShell,
  phoneShot,
  ProjButton,
  Projector,
  ProjRing,
  QrImage,
  rightShot,
  SectionTitle,
  Server,
  SERVER,
  TapRing,
  type Vote,
  VoteRow,
  usePop,
  useProgress,
  WIDE,
  World,
} from "./parts";
import { OTHERS, SARA_GENERIC, SARA_TYPED } from "./timeline";

export interface SceneProps {
  joinUrl: string;
  /** Course view: show the technique behind each step. */
  course: boolean;
}

const noop = () => undefined;

/** The projector card's Start vote button (tapped at `at`, if given). */
const startVote = (at?: number) => (
  <ProjButton at={at}>
    <Play aria-hidden className="size-5" /> Start vote
  </ProjButton>
);

/** A big round icon with a title and one line under it: the phone's simple screens. */
function PhoneMoment({
  icon,
  title,
  line,
  pop,
  tone = "raised",
  children,
}: {
  icon: ReactNode;
  title: string;
  line: string;
  pop: number;
  tone?: "raised" | "accent";
  children?: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center pt-24 text-center">
      <span
        className={`grid size-32 place-items-center rounded-full ${tone === "accent" ? "bg-accent text-on-accent" : "bg-raised text-accent"}`}
        style={{ transform: `scale(${pop})` }}
      >
        {icon}
      </span>
      <p className="mt-8 font-heading text-4xl font-extrabold" style={appear(pop, 20)}>
        {title}
      </p>
      <p className="mt-3 text-xl text-fg-muted" style={appear(pop, 30)}>
        {line}
      </p>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- 1. Join

export function Join({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const lift = (1 - spring({ frame: frame - 14, fps, config: { damping: 18 } })) * 900;
  const scanned = frame >= 82;
  const scanLine = (frame % 36) / 36;
  const flash = interpolate(frame, [76, 82, 100], [0, 0.85, 0], clamp);
  const check = usePop(84);
  const joined = Math.round(interpolate(frame, [90, 150], [0, 28], clamp));
  return (
    <>
      <World shots={[{ at: 0, s: 1.8, fx: 826, fy: 548, sx: 1010, sy: 570 }, { at: 24, len: 38, ...WIDE }]}>
        <Projector joinUrl={joinUrl} joined={joined ? `~${joined} joined` : "Joining…"} />
        <Phone joined={scanned} lift={lift}>
          {!scanned ? (
            <div className="flex h-full flex-col items-center pt-10">
              <p className="mb-6 text-xl text-fg-muted">Point the camera at the code</p>
              <div className="relative grid size-[310px] place-items-center rounded-3xl border-4 border-accent">
                <QrImage url={joinUrl} size={240} />
                <span className="absolute inset-x-5 h-1 rounded bg-accent" style={{ top: 22 + scanLine * 262, boxShadow: "0 0 18px rgba(245,181,68,.9)" }} />
              </div>
            </div>
          ) : (
            <PhoneMoment icon={<Check className="size-16" strokeWidth={3} />} title="You're in" line="No account. No name." pop={check} tone="accent" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: flash }} />
        </Phone>
      </World>
      <Headline
        n={1}
        name="Join"
        beats={[{ at: 0, title: "Scan the *code*", sub: "No account. No name." }]}
        course={course ? "Unlinkability: a fresh random token per session" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 2. Ask

export function Ask({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const typed = SARA_TYPED.slice(0, Math.floor(interpolate(frame, [30, 140], [0, SARA_TYPED.length], clamp)));
  const checking = frame >= 168;
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 6, len: 30, ...phoneShot(340) }]}>
        <Projector joinUrl={joinUrl} joined="~28 joined" action={startVote()} style={{ opacity: interpolate(frame, [6, 36], [1, 0.4], clamp) }} />
        <Phone>
          <div className="space-y-6 pt-2">
            <section>
              <SectionTitle>Questions from the class</SectionTitle>
              <p className="text-lg text-fg-muted">None to vote on right now.</p>
            </section>
            <section>
              <p className="mb-2 font-heading text-xl font-semibold">Ask a question</p>
              <div className="h-48 rounded-[var(--radius-input)] border-2 border-accent bg-raised p-4 text-xl leading-snug text-fg">
                {typed}
                {frame < 160 && <span className="ml-0.5 inline-block h-6 w-0.5 translate-y-1 bg-accent" style={{ opacity: Math.floor(frame / 8) % 2 }} />}
              </div>
              <Btn primary at={164} className="mt-4">
                {checking ? (
                  <>
                    <Loader2 aria-hidden className="size-5" style={{ transform: `rotate(${frame * 12}deg)` }} /> Checking privacy…
                  </>
                ) : (
                  "Check privacy"
                )}
              </Btn>
            </section>
          </div>
        </Phone>
      </World>
      <Headline
        n={2}
        name="Ask"
        beats={[{ at: 0, title: "Ask it the way you *talk*", sub: "Nothing shows on the projector." }]}
        course={course ? "Metadata protection: hide who asked and when" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 3. Reworded

/** A highlighter stroke that sweeps across the words. */
function Mark({ p, tone, children }: { p: number; tone: "concern" | "praise"; children: ReactNode }) {
  const color = tone === "concern" ? "rgba(240,106,106,.5)" : "rgba(52,195,143,.45)";
  return (
    <span
      className="rounded px-0.5"
      style={{ backgroundImage: `linear-gradient(${color}, ${color})`, backgroundRepeat: "no-repeat", backgroundSize: `${p * 100}% 100%` }}
    >
      {children}
    </span>
  );
}

const reveal = (p: number): CSSProperties => ({ clipPath: `inset(0 ${(1 - p) * 100}% 0 0)`, opacity: p > 0 ? 1 : 0 });

function Bullet({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <li className="flex gap-2 text-lg" style={style}>
      <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-star" />
      <span>{children}</span>
    </li>
  );
}

export function Reword({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const strike = interpolate(frame, [12, 36], [0, 1], { ...clamp, easing: easeOut });
  const cardIn = useProgress(26, 18);
  const b1 = useProgress(44, 18);
  const b2 = useProgress(62, 18);
  const flagged = interpolate(frame, [92, 110], [0, 1], clamp);
  const flagPop = usePop(100);
  const generic = frame >= 158;
  const fresh = interpolate(frame, [158, 172, 214, 232], [0, 1, 1, 0], clamp);
  const buttons = useProgress(120, 14);
  const leaving = frame >= 236;
  const fly = interpolate(frame, [236, 282], [0, 1], { ...clamp, easing: easeInOut });
  return (
    <>
      <World shots={[{ at: 0, ...phoneShot(340) }, { at: 88, len: 30, ...phoneShot(480) }, { at: 226, len: 28, ...WIDE }]}>
        <Projector joinUrl={joinUrl} joined="~28 joined" action={startVote()} style={{ opacity: interpolate(frame, [226, 254], [0.4, 1], clamp) }} />
        <Phone>
          <div className="space-y-4 pt-1">
            <p className="font-heading text-2xl font-bold">Check your question</p>
            <section className="relative rounded-[var(--radius-card)] bg-surface p-4" style={{ opacity: 1 - 0.45 * strike }}>
              <h3 className="mb-1 text-sm font-semibold text-fg-muted">Your words</h3>
              <p className="text-fg-muted">{SARA_TYPED}</p>
              <span className="absolute left-4 top-[58%] h-[3px] rounded bg-tag-concern" style={{ width: `${strike * 88}%` }} />
            </section>
            <section
              className="rounded-[var(--radius-card)] border-2 border-accent bg-raised p-4"
              style={{ ...appear(cardIn, 30), opacity: leaving ? 0 : cardIn }}
            >
              <h3 className="mb-2 text-sm font-semibold text-accent-text">What the class will see</h3>
              <ul className="space-y-2">
                <Bullet style={reveal(b1)}>{SARA_GENERIC[0]}</Bullet>
                <Bullet style={reveal(b2)}>
                  {generic ? (
                    <>
                      <Mark p={fresh} tone="praise">
                        For personal reasons
                      </Mark>
                      , I am lost.
                    </>
                  ) : (
                    <>
                      <Mark p={flagged} tone="concern">
                        I was sick last week
                      </Mark>
                      , so I am lost.
                    </>
                  )}
                </Bullet>
              </ul>
            </section>
            <div className="relative" style={{ opacity: Math.min(1, flagPop), transform: `scale(${0.85 + 0.15 * flagPop})`, transformOrigin: "top center" }}>
              {generic ? (
                <FlagBanner phrase="I was sick last week" reason="Replaced with a generic version" removed />
              ) : (
                <FlagBanner phrase="I was sick last week" reason="mentions your absence" onGeneric={noop} onEdit={noop} />
              )}
              <TapRing at={152} x={105} y={126} />
            </div>
            <div className="grid grid-cols-2 gap-3" style={appear(buttons, 16)}>
              <Btn primary at={228}>
                <Send aria-hidden className="size-5" /> Send
              </Btn>
              <Btn>Edit</Btn>
            </div>
          </div>
        </Phone>
        {leaving && fly < 1 && (
          <div
            data-theme="night"
            className="absolute w-[350px] rounded-[var(--radius-card)] border-2 border-accent bg-raised p-4 text-fg shadow-2xl"
            style={{
              left: PHONE.x + 32 + fly * 760,
              top: 345 + fly * 190 + Math.sin(fly * Math.PI) * 30,
              scale: String(1 - 0.3 * fly),
              rotate: `${fly * 8}deg`,
              opacity: interpolate(fly, [0.75, 1], [1, 0], clamp),
            }}
          >
            <p className="mb-2 text-sm font-semibold text-accent-text">What the class will see</p>
            <ul className="space-y-2">
              {SARA_GENERIC.map((b) => (
                <Bullet key={b}>{b}</Bullet>
              ))}
            </ul>
          </div>
        )}
      </World>
      <Headline
        n={3}
        name="Reworded"
        beats={[
          { at: 0, title: "Your words, *rewritten*", sub: "Your writing style can't give you away." },
          { at: 92, title: "Could it *point to you?*", sub: "One tap makes it generic." },
          { at: 226, title: "Only this version *goes out*", sub: "The original is never stored." },
        ]}
        course={course ? "Anonymization: suppress and generalize quasi-identifiers" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 4. Mixed

const MIX_CARDS = [
  { key: "sara", text: SARA_GENERIC[0], arrive: 8 },
  { key: "kanon", text: OTHERS.kanon, arrive: 52 },
  { key: "exam", text: OTHERS.exam, arrive: 80 },
  { key: "slides", text: OTHERS.slides, arrive: 108 },
] as const;

/** Card slots inside the server box, and where each card goes in the shuffle. */
const SLOT = (i: number) => ({ x: 40 + (i % 2) * 420, y: 160 + Math.floor(i / 2) * 160 });
const SHUFFLED: Record<string, number> = { sara: 3, kanon: 2, exam: 0, slides: 1 };

/** The professor's Start vote button (on the projector), tapped once enough questions wait. */
const START_TAP = 170;
function StartVote() {
  return (
    <div className="absolute right-7 top-6 flex flex-col items-end gap-1">
      <span className="text-sm text-fg-muted">On the projector</span>
      {startVote(START_TAP)}
    </div>
  );
}

export function Mix({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const projOut = interpolate(frame, [0, 16], [1, 0], clamp);
  const serverIn = useProgress(4, 20);
  const shuffle = interpolate(frame, [178, 228], [0, 1], { ...clamp, easing: easeInOut });
  const hers = interpolate(frame, [182, 200], [1, 0], clamp);
  const q = usePop(198);
  const qOut = interpolate(frame, [236, 248], [1, 0], clamp);
  const sent = usePop(6);
  const dots = Math.floor(frame / 9) % 3;
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 24, len: 30, ...rightShot(1.12) }, { at: 240, len: 28, ...WIDE }]}>
        <Projector
          joinUrl={joinUrl}
          joined="~28 joined"
          action={startVote()}
          style={{ opacity: projOut, transform: `translateY(${(1 - projOut) * 40}px)` }}
        />
        <Phone>
          <PhoneMoment icon={<Send className="size-14" />} title="Sent" line="Waits for the next vote, with the others" pop={sent}>
            <p className="mt-4 font-heading text-5xl font-bold text-accent">
              {[0, 1, 2].map((i) => (
                <span key={i} style={{ opacity: i === dots ? 1 : 0.25 }}>
                  •
                </span>
              ))}
            </p>
          </PhoneMoment>
        </Phone>
        <Server style={{ opacity: serverIn, transform: `scale(${0.94 + 0.06 * serverIn})` }}>
          <StartVote />
          {MIX_CARDS.map((c, i) => {
            const a = SLOT(i);
            const b = SLOT(SHUFFLED[c.key]);
            const x = a.x + (b.x - a.x) * shuffle;
            const y = a.y + (b.y - a.y) * shuffle - Math.sin(shuffle * Math.PI) * 70 * (i % 2 ? 1 : -1);
            const p =
              c.key === "sara"
                ? interpolate(frame, [c.arrive, c.arrive + 26], [0, 1], { ...clamp, easing: easeOut })
                : spring({ frame: frame - c.arrive, fps, config: { damping: 14 } });
            const fromX = c.key === "sara" ? -560 : 0;
            const fromY = c.key === "sara" ? 0 : -320;
            const order = SHUFFLED[c.key];
            const out = interpolate(frame, [248 + order * 7, 280 + order * 7], [0, 1], { ...clamp, easing: (t) => t * t });
            return (
              <div
                key={c.key}
                className={`absolute w-[380px] rounded-[var(--radius-card)] border-2 bg-surface p-5 text-[21px] leading-snug shadow-xl ${
                  c.key === "sara" && hers > 0.5 ? "border-accent" : "border-transparent"
                }`}
                style={{
                  left: x + (1 - p) * fromX + out * 1000,
                  top: y + (1 - p) * fromY,
                  opacity: (frame >= c.arrive ? 1 : 0) * (1 - out),
                  rotate: `${(1 - Math.min(1, p)) * (i % 2 ? 10 : -10) + Math.sin(shuffle * Math.PI) * (i % 2 ? 6 : -6)}deg`,
                }}
              >
                {c.key === "sara" && (
                  <span className="absolute -top-4 left-4 rounded-full bg-accent px-3 py-0.5 text-sm font-bold text-on-accent" style={{ opacity: hers }}>
                    Sara&apos;s
                  </span>
                )}
                {c.text}
              </div>
            );
          })}
          <span
            className="absolute font-heading text-[240px] font-extrabold leading-none text-accent"
            style={{
              left: SERVER.w / 2,
              top: SERVER.h / 2 + 20,
              transform: `translate(-50%, -50%) scale(${q})`,
              opacity: Math.min(1, q) * qOut,
              textShadow: "0 10px 40px rgba(0,0,0,.6)",
            }}
          >
            ?
          </span>
        </Server>
      </World>
      <Headline
        n={4}
        name="Mixed"
        beats={[
          { at: 0, title: "Mixed with the *others*", sub: "Questions wait. Nothing is shown yet." },
          { at: 140, title: "The professor starts the *vote*", sub: "All of them leave together. Never fewer than 3." },
          { at: 200, title: "Which one is *Sara's?*", sub: "Shuffled. Nobody can tell." },
        ]}
        course={course ? "Threshold batch mix: b = 3, one batch per round, random order" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 5. Vote

const VOTE_LIST = [OTHERS.kanon, SARA_GENERIC[0], OTHERS.exam];

function VoteList({ choices, ats = [] }: { choices: (Vote | undefined)[]; ats?: number[] }) {
  return (
    <div className="space-y-3">
      {VOTE_LIST.map((q, i) => (
        <article key={q} className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4">
          <p className="text-[17px] leading-snug">{q}</p>
          <VoteRow chosen={choices[i]} at={choices[i] ? ats[i] : undefined} />
        </article>
      ))}
    </div>
  );
}

/** What five classmates tap, and when (frames). */
const CLASSMATES: [number, Vote][][] = [
  [
    [176, "d"],
    [196, "a"],
    [222, "a"],
  ],
  [
    [186, "a"],
    [206, "a"],
    [236, "d"],
  ],
  [
    [192, "s"],
    [214, "a"],
    [240, "a"],
  ],
  [
    [180, "d"],
    [226, "a"],
    [246, "s"],
  ],
  [
    [200, "a"],
    [218, "a"],
    [250, "a"],
  ],
];

export function Vote({ course }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ats = [95, 60, 128];
  const sara: (Vote | undefined)[] = [frame >= ats[0] ? "d" : undefined, frame >= ats[1] ? "a" : undefined, frame >= ats[2] ? "a" : undefined];
  const listIn = [useProgress(4, 16), useProgress(11, 16), useProgress(18, 16)];
  const label = useProgress(200, 14);
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 4, len: 26, ...phoneShot(395, 1.5) }, { at: 156, len: 30, ...WIDE }]}>
        <Phone>
          <SectionTitle>Questions from the class</SectionTitle>
          <div className="space-y-3">
            {VOTE_LIST.map((q, i) => (
              <article
                key={q}
                className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4"
                style={{ opacity: listIn[i], transform: `translateX(${(1 - listIn[i]) * 90}px)` }}
              >
                <p className="text-[17px] leading-snug">{q}</p>
                <VoteRow chosen={sara[i]} at={ats[i]} />
              </article>
            ))}
          </div>
        </Phone>
        {CLASSMATES.map((taps, m) => {
          const p = spring({ frame: frame - 160 - m * 5, fps, config: { damping: 15 } });
          return (
            <PhoneShell key={m} x={690 + m * 168} y={420 + (m % 2) * 24 + (1 - p) * 520} scale={0.34}>
              <SectionTitle>Questions from the class</SectionTitle>
              <VoteList choices={taps.map(([at, v]) => (frame >= at ? v : undefined))} ats={taps.map(([at]) => at)} />
            </PhoneShell>
          );
        })}
        <p className="absolute text-center font-heading text-lg font-bold text-fg-muted" style={{ left: 690, top: 740, width: 810, opacity: label }}>
          The rest of the class
        </p>
      </World>
      <Headline
        n={5}
        name="Vote"
        beats={[
          { at: 0, title: "The class *votes*", sub: "Agree, Disagree or Skip." },
          { at: 158, title: "Same list on *every phone*", sub: "No counts are shown while voting." },
        ]}
        course={course ? "No live counts: nothing to subtract (differencing)" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 6. Decision

/**
 * One decision per question, as the server makes it (Sparse Vector test): the
 * true share of "Agree", plus random noise, compared with the "half agree"
 * line, which gets its own noise. Only yes or no comes out.
 */
const DECISIONS = [
  { text: SARA_GENERIC[0], share: 0.72, noise: 0.05, lineNoise: 0.03, pass: true },
  { text: OTHERS.kanon, share: 0.41, noise: -0.06, lineNoise: 0.04, pass: false },
  { text: OTHERS.exam, share: 0.58, noise: -0.07, lineNoise: -0.03, pass: true },
] as const;

/** The steps of one decision, in frames from the row's start (at speed 1). */
const STEP = { noise: 60, line: 120, judge: 180 } as const;
const ROW_TOP = 64;
const ROW_GAP = 142;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const signed = (x: number) => `${x < 0 ? "−" : "+"}${Math.round(Math.abs(x) * 100)}`;

/** A label over (or under) a point of the bar. During a roll it turns into a dice chip. */
function BarLabel({ left, top, rolling, spin, show, children }: { left: number; top: number; rolling: boolean; spin: number; show: boolean; children: ReactNode }) {
  if (!show && !rolling) return null;
  return (
    <span
      className={`absolute inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[17px] font-bold tabular shadow-md ${
        rolling ? "bg-accent text-on-accent" : "bg-raised text-fg"
      }`}
      style={{ left: `${left * 100}%`, top, transform: "translateX(-50%)" }}
    >
      {rolling && <Dices aria-hidden className="size-5" style={{ rotate: `${spin}deg` }} />}
      {show && children}
    </span>
  );
}

function DecisionRow({
  d,
  index,
  start,
  speed,
  detailed,
  shift = 0,
  gone = 0,
}: {
  d: (typeof DECISIONS)[number];
  index: number;
  start: number;
  /** 1 for the slow, explained row; faster for the others. */
  speed: number;
  /** Show the numbers (true share, noise, noisy line). */
  detailed: boolean;
  shift?: number;
  gone?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame - start) * speed;
  const ease = { ...clamp, easing: easeInOut };
  const grow = interpolate(t, [0, 24], [0, d.share], { ...clamp, easing: easeOut });
  const value = grow + interpolate(t, [STEP.noise, STEP.noise + 24], [0, d.noise], ease);
  const line = 0.5 + interpolate(t, [STEP.line, STEP.line + 24], [0, d.lineNoise], ease);
  const judged = interpolate(t, [STEP.judge, STEP.judge + 10], [0, 1], clamp);
  const stamp = spring({ frame: frame - start - (STEP.judge + 8) / speed, fps, config: { damping: 14, mass: 0.6 } });
  const rolling = (at: number) => t >= at - 8 && t < at + 32;
  const spin = (at: number) => interpolate(t, [at - 8, at + 24], [0, 720], { ...clamp, easing: easeOut });
  const shown = interpolate(t, [-12, 0], [0, 1], clamp);
  const valueText = t < STEP.noise - 8 ? `True ${pct(d.share)}` : rolling(STEP.noise) ? `noise ${signed(d.noise)}` : `With noise ${pct(d.share + d.noise)}`;
  const lineText = t < STEP.line - 8 ? "Half agree 50%" : rolling(STEP.line) ? `noise ${signed(d.lineNoise)}` : `Noisy line ${pct(0.5 + d.lineNoise)}`;
  return (
    <div
      className="absolute inset-x-10"
      style={{ top: ROW_TOP + index * ROW_GAP - shift, opacity: shown * (1 - gone), transform: `translateX(${-gone * 80}px)` }}
    >
      <p className="truncate pr-[210px] text-[22px] leading-snug">{d.text}</p>
      <div className="mt-1 flex items-center gap-5">
        <div className="relative h-[100px] flex-1">
          <BarLabel left={value} top={0} rolling={rolling(STEP.noise)} spin={spin(STEP.noise)} show={detailed && t >= 10}>
            {valueText}
          </BarLabel>
          <div className="absolute inset-x-0 top-[34px] h-10 rounded-lg bg-raised">
            <div className="absolute inset-y-0 left-0 overflow-hidden rounded-lg bg-star/80" style={{ width: `${value * 100}%` }}>
              <div className={`absolute inset-0 ${d.pass ? "bg-tag-praise" : "bg-tag-concern"}`} style={{ opacity: judged * 0.9 }} />
            </div>
            {/* Where the bar and the line were before the noise. */}
            <div
              className="absolute inset-y-[-4px] border-l-2 border-dashed border-fg"
              style={{ left: `${d.share * 100}%`, opacity: interpolate(t, [STEP.noise, STEP.noise + 10], [0, 0.6], clamp) }}
            />
            <div
              className="absolute inset-y-[-4px] border-l-2 border-dashed border-fg"
              style={{ left: `${50}%`, opacity: interpolate(t, [STEP.line, STEP.line + 10], [0, 0.45], clamp) }}
            />
            <div
              className="absolute inset-y-[-9px] w-1.5 -translate-x-1/2 rounded bg-fg"
              style={{ left: `${line * 100}%`, boxShadow: "0 0 0 2px rgba(3,6,16,.85)" }}
            />
          </div>
          <BarLabel left={line} top={80} rolling={rolling(STEP.line)} spin={spin(STEP.line)} show={detailed}>
            {lineText}
          </BarLabel>
        </div>
        <span
          className={`inline-flex w-[190px] shrink-0 items-center justify-center gap-2 rounded-lg border-[3px] py-1 font-heading text-2xl font-extrabold uppercase ${
            d.pass ? "border-tag-praise text-tag-praise" : "border-tag-concern text-tag-concern"
          }`}
          style={{ opacity: Math.min(1, Math.max(0, stamp)), transform: `scale(${2.2 - 1.2 * stamp}) rotate(-8deg)` }}
        >
          {d.pass ? <Check aria-hidden className="size-6" strokeWidth={3} /> : <Trash2 aria-hidden className="size-6" />}
          {d.pass ? "Approved" : "Deleted"}
        </span>
      </div>
    </div>
  );
}

/** The professor taps End vote now; then the first row is explained slowly, the other two quickly. */
const END_TAP = 36;
const ROWS = [
  { start: 90, speed: 1, detailed: true },
  { start: 334, speed: 3, detailed: false },
  { start: 346, speed: 3, detailed: false },
];
const COLLAPSE = 430;
/** Close on the first row's bar. */
const BAR_SHOT = { s: 1.6, fx: 1090, fy: 485, sx: 800, sy: 650 };
const PROJ_SHOT = { s: 1.25, fx: 1080, fy: 560, sx: 1060, sy: 620 };

export function Decide({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const projOut = interpolate(frame, [46, 66], [1, 0], clamp);
  const serverIn = useProgress(52, 20);
  const lock = usePop(END_TAP + 6);
  const secs = Math.max(0, 25 - Math.floor(Math.min(frame, END_TAP) / 30));
  const gone = interpolate(frame, [COLLAPSE, COLLAPSE + 28], [0, 1], { ...clamp, easing: easeInOut });
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 2, len: 22, ...PROJ_SHOT }, { at: 60, len: 32, ...BAR_SHOT }, { at: 316, len: 26, ...rightShot(1.12) }, { at: 452, len: 26, ...WIDE }]}>
        <Phone>
          <PhoneMoment icon={<Lock className="size-14" />} title="Voting closed" line="Nobody sees the counts." pop={lock} />
        </Phone>
        <Projector
          joinUrl={joinUrl}
          joined="~28 joined"
          stage="vote"
          action={
            <>
              <ProjRing left={secs / 60} label={`0:${String(secs).padStart(2, "0")}`} />
              <ProjButton quiet at={END_TAP}>
                End vote now
              </ProjButton>
            </>
          }
          style={{ opacity: projOut }}
        />
        <Server style={{ opacity: serverIn, transform: `scale(${0.94 + 0.06 * serverIn})` }}>
          {DECISIONS.map((d, i) => (
            <DecisionRow key={d.text} d={d} index={i} {...ROWS[i]} gone={i === 1 ? gone : 0} shift={i === 2 ? gone * ROW_GAP : 0} />
          ))}
        </Server>
      </World>
      <Headline
        n={6}
        name="Decision"
        beats={[
          { at: 0, title: "The professor ends the *vote*", sub: "Or the timer runs out. Now the server decides." },
          { at: 88, title: "First, the *true* share", sub: "Only the server sees it, for a moment." },
          { at: 146, title: "Then add random *noise*", sub: "One vote moves the bar about 3%. The dice move it more." },
          { at: 206, title: "The line gets noise *too*", sub: "So nobody can work backwards from the answer." },
          { at: 266, title: "Above the line: *approved*", sub: "Only yes or no leaves the server. No number." },
          { at: 328, title: "Every question, *once*", sub: "Close to the line, it is almost a coin flip." },
          { at: 424, title: "Rejected means *deleted*", sub: "Its votes are deleted too." },
        ]}
        course={course ? "Sparse Vector Technique: noisy count vs noisy threshold, Laplace noise, ε = 1 per approval" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 7. On the screen

export function Screen({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const projIn = useProgress(0, 18);
  const first = usePop(40);
  const second = usePop(76);
  const glow = interpolate(frame, [50, 80, 120], [0, 1, 0.35], clamp);
  const list = useProgress(150, 16);
  const stepT = useProgress(14, 22);
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 8, len: 30, s: 1.5, fx: 1190, fy: 600, sx: 1000, sy: 640 }, { at: 140, len: 30, ...WIDE }]}>
        <Projector
          joinUrl={joinUrl}
          joined="~28 joined"
          stage="results"
          stepT={stepT}
          sub="2 new questions on the screen."
          action={
            <ProjButton>
              <Play aria-hidden className="size-5" /> Next round
            </ProjButton>
          }
          items={[
            {
              bullets: SARA_GENERIC,
              fresh: true,
              style: {
                opacity: Math.min(1, first),
                transform: `scale(${0.6 + 0.4 * first})`,
                transformOrigin: "left center",
                boxShadow: `0 0 0 ${3 + 3 * glow}px rgba(245,181,68,${0.4 + 0.5 * glow})`,
              },
            },
            {
              bullets: [OTHERS.exam],
              fresh: true,
              style: { opacity: Math.min(1, second), transform: `scale(${0.6 + 0.4 * second})`, transformOrigin: "left center" },
            },
          ]}
          style={{ opacity: projIn, transform: `scale(${0.94 + 0.06 * projIn})` }}
        />
        <Phone>
          <SectionTitle>Questions from the class</SectionTitle>
          <p className="text-lg text-fg-muted">None to vote on right now.</p>
          <div className="mt-8" style={appear(list, 30)}>
            <SectionTitle icon="screen">On the big screen</SectionTitle>
            <div className="space-y-3">
              <article className="rounded-[var(--radius-card)] bg-surface p-4">
                {SARA_GENERIC.map((b) => (
                  <p key={b} className="text-lg">
                    {b}
                  </p>
                ))}
              </article>
              <article className="rounded-[var(--radius-card)] bg-surface p-4">
                <p className="text-lg">{OTHERS.exam}</p>
              </article>
            </div>
          </div>
        </Phone>
      </World>
      <Headline
        n={7}
        name="On the screen"
        beats={[
          { at: 0, title: "On the big *screen*", sub: "Only what the class approved." },
          { at: 140, title: "Not who *asked*", sub: "Not who voted. Not even the professor." },
        ]}
        course={course ? "No counts or percentages shown · budget 1 + 3 × 1 = 4 ≤ ε cap 5" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- end

export function End() {
  const logo = usePop(0);
  const name = useProgress(12, 18);
  const line = useProgress(30, 18);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 text-center text-fg">
      <div style={{ transform: `scale(${0.6 + 0.4 * logo}) rotate(${(1 - Math.min(1, logo)) * -20}deg)`, opacity: Math.min(1, logo) }}>
        <LogoMark size={190} />
      </div>
      <p className="font-heading text-[110px] font-extrabold leading-none" style={appear(name, 30)}>
        HamsRound
      </p>
      <p className="text-5xl font-bold text-fg-muted" style={appear(line, 30)}>
        Ask it straight. <span className="text-accent">Stay unseen.</span>
      </p>
    </div>
  );
}
