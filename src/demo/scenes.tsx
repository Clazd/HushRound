/**
 * The demo's chapters. Each one has a "world" (Ali's phone big on the left,
 * the projector or the server smaller on the right) that the camera zooms
 * into, and a short headline on the right. Frame numbers are relative to the
 * chapter.
 */
import { ArrowRight, Check, Dices, Hourglass, Loader2, Play, Send, Square, ThumbsUp, Trash2 } from "lucide-react";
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
  type ProjStage,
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
import { BOARD_TEXT, PHONE_TEXT } from "@/lib/copy";
import { OTHERS, ALI_GENERIC, ALI_TYPED, ROUND2 } from "./timeline";

export interface SceneProps {
  joinUrl: string;
  /** Course view: show the technique behind each step. */
  course: boolean;
}

const noop = () => undefined;

/** The projector card's Start vote button (tapped at `at`, if given). */
const startVote = (at?: number) => (
  <ProjButton at={at}>
    <Play aria-hidden className="size-5 fill-current" /> {BOARD_TEXT.startVote}
  </ProjButton>
);

// ---------------------------------------------------------------- the student page, as the app draws it

/** A question's lines. Ali's has two, and they stay two everywhere. */
function Lines({ bullets, className }: { bullets: readonly string[]; className?: string }) {
  return (
    <>
      {bullets.map((b) => (
        <p key={b} className={className}>
          {b}
        </p>
      ))}
    </>
  );
}

/** Top of the student page: the class's questions (or "no vote"), and the rule. */
function ClassQuestions({ clock, glow = 0, children }: { clock?: string; glow?: number; children?: ReactNode }) {
  return (
    <section>
      <SectionTitle>{PHONE_TEXT.questions}</SectionTitle>
      {clock && <p className="mb-3 tabular text-fg-muted">{PHONE_TEXT.voteClock(clock)}</p>}
      {children ?? (
        <p
          className="rounded-md text-fg-muted"
          style={glow > 0 ? { color: "var(--text)", background: `rgba(245,181,68,${0.22 * glow})`, boxShadow: `0 0 0 ${6 * glow}px rgba(245,181,68,${0.22 * glow})` } : undefined}
        >
          {PHONE_TEXT.noVote}
        </p>
      )}
      <p className="mt-3 text-xs text-fg-muted">{PHONE_TEXT.rule("about half")}</p>
    </section>
  );
}

/** The ask box, empty or being typed in, with its button. */
function AskBox({ text = "", active = false, caret, button, children }: { text?: string; active?: boolean; caret?: ReactNode; button: ReactNode; children?: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <p className="mb-2 font-heading text-xl font-semibold">{PHONE_TEXT.ask}</p>
        <div className={`h-28 rounded-[var(--radius-input)] bg-raised p-4 leading-snug text-fg ${active ? "border-2 border-accent" : "border border-line-strong"}`}>
          {text}
          {caret}
        </div>
      </div>
      {button}
      {children}
      <p className="text-xs text-fg-muted">{PHONE_TEXT.footnote}</p>
    </section>
  );
}

const checkButton = (label: ReactNode = PHONE_TEXT.checkPrivacy, at?: number) => (
  <Btn primary at={at}>
    {label}
  </Btn>
);

/** After Send, the same card the app shows. */
function SentNote({ p }: { p: number }) {
  return (
    <div className="flex items-start gap-3 rounded-[var(--radius-card)] border-2 border-accent bg-surface p-4" style={appear(p, 16)}>
      <Send aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-text" />
      <p>
        <b className="font-heading">Sent.</b> {PHONE_TEXT.sent}
      </p>
    </div>
  );
}

/** "On the big screen": the projector's list, in the projector's order. */
function OnScreenList({ items }: { items: { bullets: readonly string[]; p: number }[] }) {
  if (!items.some((it) => it.p > 0)) return null;
  return (
    <section>
      <SectionTitle icon="screen">{PHONE_TEXT.onScreen}</SectionTitle>
      <div className="space-y-3">
        {items.map((it) => (
          <article key={it.bullets[0]} className="rounded-[var(--radius-card)] bg-surface p-4" style={appear(it.p, 16)}>
            <Lines bullets={it.bullets} />
          </article>
        ))}
      </div>
    </section>
  );
}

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
  const typed = ALI_TYPED.slice(0, Math.floor(interpolate(frame, [30, 140], [0, ALI_TYPED.length], clamp)));
  const checking = frame >= 168;
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 6, len: 30, ...phoneShot(400) }]}>
        <Projector joinUrl={joinUrl} joined="~28 joined" action={startVote()} style={{ opacity: interpolate(frame, [6, 36], [1, 0.4], clamp) }} />
        <Phone>
          <div className="space-y-6">
            <ClassQuestions />
            <AskBox
              text={typed}
              active
              caret={frame < 160 && <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-accent" style={{ opacity: Math.floor(frame / 8) % 2 }} />}
              button={checkButton(
                checking ? (
                  <>
                    <Loader2 aria-hidden className="size-5" style={{ transform: `rotate(${frame * 12}deg)` }} /> {PHONE_TEXT.checking}
                  </>
                ) : undefined,
                164,
              )}
            />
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
  // Sent: it goes to the server (nobody sees it), not to the projector. It lands where chapter 4 starts.
  const serverIn = interpolate(frame, [222, 242], [0, 1], clamp);
  const land = interpolate(fly, [0.55, 0.9], [0, 1], clamp);
  const from = { x: PHONE.x + 32, y: 345 };
  const to = { x: SERVER.x + 2 + SLOT(0).x, y: SERVER.y + 2 + SLOT(0).y };
  const flyAt = { left: from.x + (to.x - from.x) * fly, top: from.y + (to.y - from.y) * fly - Math.sin(fly * Math.PI) * 60 };
  return (
    <>
      <World shots={[{ at: 0, ...phoneShot(340) }, { at: 88, len: 30, ...phoneShot(480) }, { at: 226, len: 28, ...WIDE }]}>
        <Projector joinUrl={joinUrl} joined="~28 joined" action={startVote()} style={{ opacity: 0.4 * (1 - serverIn) }} />
        <Server style={{ opacity: serverIn, transform: `scale(${0.94 + 0.06 * serverIn})` }}>
          <StartVote at={1e6} />
        </Server>
        <Phone>
          <div className="space-y-4 pt-1">
            <p className="font-heading text-2xl font-bold">{PHONE_TEXT.checkTitle}</p>
            <section className="relative rounded-[var(--radius-card)] bg-surface p-4" style={{ opacity: 1 - 0.45 * strike }}>
              <h3 className="mb-1 text-sm font-semibold text-fg-muted">Your words</h3>
              <p className="text-fg-muted">{ALI_TYPED}</p>
              <span className="absolute left-4 top-[58%] h-[3px] rounded bg-tag-concern" style={{ width: `${strike * 88}%` }} />
            </section>
            <section
              className="rounded-[var(--radius-card)] border-2 border-accent bg-raised p-4"
              style={{ ...appear(cardIn, 30), opacity: leaving ? 0 : cardIn }}
            >
              <h3 className="mb-2 text-sm font-semibold text-accent-text">What the class will see</h3>
              <ul className="space-y-2">
                <Bullet style={reveal(b1)}>{ALI_GENERIC[0]}</Bullet>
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
                <FlagBanner phrase="I was sick last week" reason={PHONE_TEXT.replaced} removed />
              ) : (
                <FlagBanner phrase="I was sick last week" reason="mentions your absence" onGeneric={noop} onEdit={noop} />
              )}
              <TapRing at={152} x={105} y={126} />
            </div>
            <div className="space-y-3" style={appear(buttons, 16)}>
              <div className="grid grid-cols-2 gap-3">
                <Btn primary at={228}>
                  <Send aria-hidden className="size-5" /> {PHONE_TEXT.send}
                </Btn>
                <Btn>Edit</Btn>
              </div>
              <p className="text-xs text-fg-muted">{PHONE_TEXT.sendNote}</p>
            </div>
          </div>
        </Phone>
        {leaving && (
          <>
            {land < 1 && (
              <div
                data-theme="night"
                className="absolute w-[350px] rounded-[var(--radius-card)] border-2 border-accent bg-raised p-4 text-fg shadow-2xl"
                style={{ ...flyAt, rotate: `${Math.sin(fly * Math.PI) * 6}deg`, opacity: 1 - land }}
              >
                <p className="mb-2 text-sm font-semibold text-accent-text">What the class will see</p>
                <ul className="space-y-2">
                  {ALI_GENERIC.map((b) => (
                    <Bullet key={b}>{b}</Bullet>
                  ))}
                </ul>
              </div>
            )}
            {/* The same card as it waits on the server: exactly where chapter 4 shows it. */}
            <div
              data-theme="night"
              className="absolute w-[380px] rounded-[var(--radius-card)] border-2 border-accent bg-surface p-5 text-[20px] leading-snug text-fg shadow-xl"
              style={{ ...flyAt, rotate: `${Math.sin(fly * Math.PI) * 6}deg`, opacity: land }}
            >
              <span className="absolute -top-4 left-4 rounded-full bg-accent px-3 py-0.5 text-sm font-bold text-on-accent">Ali&apos;s</span>
              <Lines bullets={ROUND.ali} />
            </div>
          </>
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

/** The three questions of round 1. Ali's keeps its two lines everywhere. */
const ROUND = {
  ali: ALI_GENERIC,
  kanon: [OTHERS.kanon],
  exam: [OTHERS.exam],
} as const;
type QKey = keyof typeof ROUND;

const MIX_CARDS: { key: QKey; arrive: number }[] = [
  // Already there: it landed at the end of chapter 3.
  { key: "ali", arrive: 0 },
  { key: "kanon", arrive: 52 },
  { key: "exam", arrive: 80 },
];

/** Card slots inside the server box, and where each card goes in the shuffle. */
const SLOT = (i: number) => ({ x: 40 + (i % 2) * 420, y: i < 2 ? 128 : 312 });
/** The shuffled order: the order every phone shows in the vote. */
const SHUFFLED: Record<QKey, number> = { kanon: 0, exam: 1, ali: 2 };
const VOTE_ORDER = (Object.keys(SHUFFLED) as QKey[]).sort((a, b) => SHUFFLED[a] - SHUFFLED[b]);

/**
 * Pool mix: a classmate's question (index into ROUND2) that is waiting too, but
 * that Start vote keeps back at random. It stays on the server, unseen, and
 * goes in round 2's vote, so nobody can tell which round it was written in.
 */
const KEPT_Q = 1;
const KEPT_IN = 112;
const KEPT_AT = 300;
/** It sits in the box's 4th slot, in both rounds. */
const KEPT_SLOT = SLOT(3);
/** The voted questions leave for the phones after the kept one is marked, so all 4 are seen together. */
const MIX_OUT = 340;
function KeptTag({ children, p = 1 }: { children: ReactNode; p?: number }) {
  return (
    <span
      className="absolute -top-4 left-4 inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-raised px-3 py-0.5 text-sm font-bold text-fg"
      style={{ opacity: p }}
    >
      <Hourglass aria-hidden className="size-3.5" />
      {children}
    </span>
  );
}

/** The professor's Start vote button (on the projector), tapped once enough questions wait. */
const START_TAP = 170;
function StartVote({ at = START_TAP }: { at?: number }) {
  const frame = useCurrentFrame();
  return (
    <div className="absolute right-7 top-6 flex flex-col items-end gap-1">
      <span className="text-sm text-fg-muted">On the projector</span>
      {frame < at + 8 ? (
        startVote(at)
      ) : (
        <ProjButton quiet>
          <ThumbsUp aria-hidden className="size-5" /> Voting…
        </ProjButton>
      )}
    </div>
  );
}

export function Mix({ course }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shuffle = interpolate(frame, [178, 228], [0, 1], { ...clamp, easing: easeInOut });
  const his = interpolate(frame, [182, 200], [1, 0], clamp);
  const q = usePop(198);
  const qOut = interpolate(frame, [292, 304], [1, 0], clamp);
  const sent = useProgress(4, 16);
  const kept = spring({ frame: frame - KEPT_IN, fps, config: { damping: 14 } });
  const keptTag = interpolate(frame, [KEPT_AT, KEPT_AT + 12], [0, 1], clamp);
  return (
    <>
      <World
        shots={[
          { at: 0, ...WIDE },
          { at: 24, len: 30, ...rightShot(1.12) },
          { at: 410, len: 28, ...WIDE },
        ]}
      >
        <Phone>
          <div className="space-y-6">
            <ClassQuestions />
            <AskBox button={checkButton()}>
              <SentNote p={sent} />
            </AskBox>
          </div>
        </Phone>
        <Server>
          <StartVote />
          {MIX_CARDS.map((c, i) => {
            const a = SLOT(i);
            const b = SLOT(SHUFFLED[c.key]);
            const x = a.x + (b.x - a.x) * shuffle;
            const y = a.y + (b.y - a.y) * shuffle - Math.sin(shuffle * Math.PI) * 60 * (i % 2 ? 1 : -1);
            const p = c.key === "ali" ? 1 : spring({ frame: frame - c.arrive, fps, config: { damping: 14 } });
            const fromY = -110;
            const order = SHUFFLED[c.key];
            // They leave for the phones only at the very end, so the box is never empty on screen.
            const out = interpolate(frame, [MIX_OUT + order * 6, MIX_OUT + 24 + order * 6], [0, 1], { ...clamp, easing: (t) => t * t });
            return (
              <div
                key={c.key}
                className={`absolute w-[380px] rounded-[var(--radius-card)] border-2 bg-surface p-5 text-[20px] leading-snug shadow-xl ${
                  c.key === "ali" && his > 0.5 ? "border-accent" : "border-transparent"
                }`}
                style={{
                  left: x + out * 1000,
                  top: y + (1 - p) * fromY,
                  opacity: (frame >= c.arrive ? Math.min(1, p * 2) : 0) * (1 - out),
                  rotate: `${(1 - Math.min(1, p)) * (i % 2 ? 10 : -10) + Math.sin(shuffle * Math.PI) * (i % 2 ? 6 : -6)}deg`,
                }}
              >
                {c.key === "ali" && (
                  <span className="absolute -top-4 left-4 rounded-full bg-accent px-3 py-0.5 text-sm font-bold text-on-accent" style={{ opacity: his }}>
                    Ali&apos;s
                  </span>
                )}
                <Lines bullets={ROUND[c.key]} />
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
          {/* Waiting like the others, but kept back at random by Start vote: it stays for the next round. */}
          <div
            className={`absolute w-[380px] rounded-[var(--radius-card)] border-2 bg-surface p-5 text-[20px] leading-snug shadow-xl ${
              keptTag > 0.5 ? "border-dashed border-line-strong" : "border-transparent"
            }`}
            style={{
              left: KEPT_SLOT.x,
              top: KEPT_SLOT.y + (1 - kept) * -110,
              opacity: frame >= KEPT_IN ? Math.min(1, kept * 2) : 0,
              rotate: `${(1 - Math.min(1, kept)) * 10}deg`,
            }}
          >
            <KeptTag p={keptTag}>Kept for the next round</KeptTag>
            {ROUND2[KEPT_Q]}
            <p className="mt-2 text-base text-fg-muted" style={{ opacity: keptTag }}>
              Picked at random. Not in this vote.
            </p>
          </div>
        </Server>
      </World>
      <Headline
        n={4}
        name="Mixed"
        beats={[
          { at: 0, title: "Mixed with the *others*", sub: "Questions wait. Nothing is shown yet." },
          { at: 140, title: "The *vote* starts", sub: "The professor taps Start vote. At least 3 leave together." },
          { at: 200, title: "Which one is *Ali's?*", sub: "Shuffled. Nobody can tell." },
          { at: KEPT_AT - 8, title: "One *stays* in the pool", sub: "Picked at random. It goes in the next vote." },
        ]}
        course={course ? "Threshold pool mix: b = 3, a random few kept for the next round, random order" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 5. Vote

/** The vote's time left, counting down across the Vote and Decision chapters. */
export const voteClock = (secs: number) => {
  const s = Math.max(0, secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The vote list, in the shuffled order, as every phone shows it. */
function VoteItems({
  list = VOTE_ORDER.map((k) => ROUND[k]),
  choices,
  ats = [],
  enter,
}: {
  list?: readonly (readonly string[])[];
  choices: (Vote | undefined)[];
  ats?: number[];
  enter?: number[];
}) {
  return (
    <div className="space-y-3">
      {list.map((bullets, i) => (
        <article
          key={bullets[0]}
          className="space-y-3 rounded-[var(--radius-card)] bg-surface p-4"
          style={enter ? { opacity: enter[i], transform: `translateX(${(1 - enter[i]) * 90}px)` } : undefined}
        >
          <Lines bullets={bullets} className="text-lg leading-snug" />
          <VoteRow chosen={choices[i]} at={choices[i] ? ats[i] : undefined} />
        </article>
      ))}
    </div>
  );
}

/** Ali's votes, in list order (kanon, exam, his own) and when he taps them. */
const ALI_VOTES: Vote[] = ["d", "a", "a"];
const ALI_TAPS = [95, 128, 60];
const aliChoices = (frame: number) => ALI_VOTES.map((v, i) => (frame >= ALI_TAPS[i] ? v : undefined));

/** What five classmates tap, and when (frames). */
const CLASSMATES: [number, Vote][][] = [
  [
    [176, "d"],
    [196, "a"],
    [222, "a"],
  ],
  [
    [186, "s"],
    [206, "a"],
    [236, "a"],
  ],
  [
    [192, "d"],
    [214, "a"],
    [240, "a"],
  ],
  [
    [180, "a"],
    [226, "s"],
    [246, "a"],
  ],
  [
    [200, "d"],
    [218, "a"],
    [250, "a"],
  ],
];

export function Vote({ course }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = [useProgress(4, 16), useProgress(11, 16), useProgress(18, 16)];
  const label = useProgress(200, 14);
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 4, len: 26, ...phoneShot(470, 1.4) }, { at: 156, len: 30, ...WIDE }]}>
        <Phone>
          <ClassQuestions clock={voteClock(34 - Math.floor(frame / 30))}>
            <VoteItems choices={aliChoices(frame)} ats={ALI_TAPS} enter={enter} />
          </ClassQuestions>
        </Phone>
        {CLASSMATES.map((taps, m) => {
          const p = spring({ frame: frame - 160 - m * 5, fps, config: { damping: 15 } });
          return (
            <PhoneShell key={m} x={690 + m * 168} y={420 + (m % 2) * 24 + (1 - p) * 520} scale={0.34}>
              <ClassQuestions clock={voteClock(34 - Math.floor(frame / 30))}>
                <VoteItems choices={taps.map(([at, v]) => (frame >= at ? v : undefined))} ats={taps.map(([at]) => at)} />
              </ClassQuestions>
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
  { key: "ali", share: 0.72, noise: 0.05, lineNoise: 0.03, pass: true },
  { key: "kanon", share: 0.41, noise: -0.06, lineNoise: 0.04, pass: false },
  { key: "exam", share: 0.58, noise: -0.07, lineNoise: -0.03, pass: true },
] as const;

/** The steps of one decision, in frames from the row's start (at speed 1). */
const STEP = { noise: 60, line: 120, judge: 180 } as const;
/** Where each row starts in the server box (Ali's has two lines of text). */
const ROW_TOPS = [56, 222, 360];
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
      style={{ top: ROW_TOPS[index] - shift, opacity: shown * (1 - gone), transform: `translateX(${-gone * 80}px)` }}
    >
      <Lines bullets={ROUND[d.key]} className="text-[20px] leading-snug" />
      <div className="mt-1 flex items-center gap-5">
        <div className="relative h-[96px] flex-1">
          <BarLabel left={value} top={0} rolling={rolling(STEP.noise)} spin={spin(STEP.noise)} show={detailed && t >= 10}>
            {valueText}
          </BarLabel>
          <div className="absolute inset-x-0 top-[32px] h-10 rounded-lg bg-raised">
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
          <BarLabel left={line} top={76} rolling={rolling(STEP.line)} spin={spin(STEP.line)} show={detailed}>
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
  // The vote's clock carries on from the Vote chapter (0:34 → 0:26 there).
  const secs = Math.max(0, 25 - Math.floor(Math.min(frame, END_TAP) / 30));
  const ended = frame >= END_TAP + 4;
  const gone = interpolate(frame, [COLLAPSE, COLLAPSE + 28], [0, 1], { ...clamp, easing: easeInOut });
  return (
    <>
      <World shots={[{ at: 0, ...WIDE }, { at: 2, len: 22, ...PROJ_SHOT }, { at: 60, len: 32, ...BAR_SHOT }, { at: 316, len: 26, ...rightShot(1.12) }, { at: 452, len: 26, ...WIDE }]}>
        <Phone>
          {ended ? (
            <div className="space-y-6">
              <ClassQuestions />
              <AskBox button={checkButton()} />
            </div>
          ) : (
            <ClassQuestions clock={voteClock(secs)}>
              <VoteItems choices={aliChoices(Infinity)} />
            </ClassQuestions>
          )}
        </Phone>
        <Projector
          joinUrl={joinUrl}
          joined="~28 joined"
          stage="vote"
          icon={<ProjRing left={secs / 90} label={voteClock(secs)} />}
          action={
            <ProjButton quiet at={END_TAP}>
              <Square aria-hidden className="size-4 fill-current" /> {BOARD_TEXT.endVote}
            </ProjButton>
          }
          style={{ opacity: projOut }}
        />
        <Server style={{ opacity: serverIn, transform: `scale(${0.94 + 0.06 * serverIn})` }}>
          {DECISIONS.map((d, i) => (
            <DecisionRow
              key={d.key}
              d={d}
              index={i}
              {...ROWS[i]}
              gone={i === 1 ? gone : 0}
              shift={i === 2 ? gone * (ROW_TOPS[2] - ROW_TOPS[1]) : 0}
            />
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

/** The professor taps Next round: round 2 starts, and only new questions go in its vote. */
const NEXT_TAP = 228;

export function Screen({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const projIn = useProgress(0, 18);
  const first = usePop(40);
  const second = usePop(76);
  const glow = interpolate(frame, [50, 80, 120], [0, 1, 0.35], clamp);
  const stepT = useProgress(14, 22);
  const round2 = frame >= NEXT_TAP + 6;
  const askT = useProgress(NEXT_TAP + 6, 20);
  // On the phone, "New questions go in the next vote" lights up when round 2 starts.
  const nextGlow = interpolate(frame, [NEXT_TAP + 14, NEXT_TAP + 30, 300, 330], [0, 1, 1, 0.6], clamp);
  const shots = [
    { at: 0, ...WIDE },
    { at: 8, len: 30, s: 1.5, fx: 1190, fy: 600, sx: 1000, sy: 640 },
    { at: 140, len: 30, ...WIDE },
    { at: 196, len: 28, s: 1.4, fx: 1190, fy: 520, sx: 1000, sy: 620 },
    { at: 266, len: 26, ...WIDE },
  ];
  return (
    <>
      <World shots={shots}>
        {round2 && (
          <Projector
            joinUrl={joinUrl}
            joined="~28 joined"
            round={2}
            stage="ask"
            stepT={askT}
            action={startVote()}
            items={[{ bullets: ROUND.ali }, { bullets: ROUND.exam }]}
            listRound={1}
          />
        )}
        <Projector
          joinUrl={joinUrl}
          joined="~28 joined"
          stage="results"
          stepT={stepT}
          action={
            <ProjButton at={NEXT_TAP}>
              {BOARD_TEXT.nextRound} <ArrowRight aria-hidden className="size-5" />
            </ProjButton>
          }
          items={[
            {
              bullets: ROUND.ali,
              style: {
                opacity: Math.min(1, first),
                transform: `scale(${0.6 + 0.4 * first})`,
                transformOrigin: "left center",
                boxShadow: `0 0 0 ${3 + 3 * glow}px rgba(245,181,68,${0.4 + 0.5 * glow})`,
              },
            },
            {
              bullets: ROUND.exam,
              style: { opacity: Math.min(1, second), transform: `scale(${0.6 + 0.4 * second})`, transformOrigin: "left center" },
            },
          ]}
          style={{ opacity: round2 ? 0 : projIn, transform: `scale(${0.94 + 0.06 * projIn})` }}
        />
        <Phone>
          {/* The same moment as the projector: both lists update together. */}
          <div className="space-y-6">
            <ClassQuestions glow={nextGlow} />
            <AskBox button={checkButton()} />
            <OnScreenList
              items={[
                { bullets: ROUND.ali, p: Math.min(1, first) },
                { bullets: ROUND.exam, p: Math.min(1, second) },
              ]}
            />
          </div>
        </Phone>
      </World>
      <Headline
        n={7}
        name="On the screen"
        beats={[
          { at: 0, title: "On the big *screen*", sub: "Only what the class approved." },
          { at: 140, title: "Not who *asked*", sub: "Not who voted. Not even the professor." },
          { at: 230, title: "Then *round 2*", sub: "These stay up until the next vote starts." },
        ]}
        course={course ? "No counts or percentages shown · each decision ε = 1, the session total shown to the host" : undefined}
      />
    </>
  );
}

// ---------------------------------------------------------------- 8. Round 2

/**
 * Round 2's questions in the server box (index into ROUND2), and where the
 * shuffle puts them. The first is the one kept back in round 1, already waiting.
 */
const R2_ARRIVE = [KEPT_Q, 0, 2];
const R2_LIST = ROUND2.map((t) => [t]);
const R2_START = 104;
const R2_TAPS = [168, 188, 206];
const R2_VOTES: Vote[] = ["a", "d", "a"];
const R2_END = 246;
const R2_NEXT = 336;

/**
 * The next round, on both sides: new questions wait unseen, the professor
 * starts the vote (round 1's questions leave the screen), phones show only the
 * new questions, one more is approved, and the professor can go on to the
 * next round: there is no limit on rounds.
 */
export function Round2({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const projOn = interpolate(frame, [30, 46, 136, 152], [1, 0, 0, 1], clamp);
  const serverIn = interpolate(frame, [36, 52, 134, 150], [0, 1, 1, 0], clamp);
  const shuffle = interpolate(frame, [R2_START + 4, R2_START + 20], [0, 1], { ...clamp, easing: easeInOut });
  const voting = frame >= R2_START + 8 && frame < R2_END + 4;
  const ended = frame >= R2_END + 4;
  const secs = 90 - Math.floor(Math.max(0, frame - R2_START) / 30);
  const third = usePop(R2_END + 12);
  const stage: ProjStage = ended ? "results" : voting ? "vote" : "ask";
  // Round 1's questions stay up while students ask; the vote clears the screen; then round 2's result.
  const items = ended
    ? [{ bullets: R2_LIST[2], style: { opacity: Math.min(1, third), transform: `scale(${0.6 + 0.4 * third})`, transformOrigin: "left center" } }]
    : voting
      ? []
      : [{ bullets: ROUND.ali }, { bullets: ROUND.exam }];
  return (
    <>
      <World
        shots={[
          { at: 0, ...WIDE },
          { at: 30, len: 24, ...rightShot(1.12) },
          { at: 140, len: 26, ...phoneShot(400, 1.4) },
          { at: 228, len: 24, ...WIDE },
        ]}
      >
        <Projector
          joinUrl={joinUrl}
          joined="~28 joined"
          round={2}
          stage={stage}
          icon={stage === "vote" ? <ProjRing left={secs / 90} label={voteClock(secs)} /> : undefined}
          action={
            stage === "ask" ? (
              startVote()
            ) : stage === "vote" ? (
              <ProjButton quiet at={R2_END}>
                <Square aria-hidden className="size-4 fill-current" /> {BOARD_TEXT.endVote}
              </ProjButton>
            ) : (
              <ProjButton at={R2_NEXT}>
                {BOARD_TEXT.nextRound} <ArrowRight aria-hidden className="size-4" />
              </ProjButton>
            )
          }
          items={items}
          listRound={ended ? 2 : 1}
          style={{ opacity: projOn }}
        />
        <Phone>
          {ended ? (
            <div className="space-y-6">
              <ClassQuestions />
              <AskBox button={checkButton()} />
              <OnScreenList items={[{ bullets: R2_LIST[2], p: Math.min(1, third) }]} />
            </div>
          ) : voting ? (
            <ClassQuestions clock={voteClock(secs)}>
              <VoteItems list={R2_LIST} choices={R2_VOTES.map((v, i) => (frame >= R2_TAPS[i] ? v : undefined))} ats={R2_TAPS} />
            </ClassQuestions>
          ) : (
            <div className="space-y-6">
              <ClassQuestions />
              <AskBox button={checkButton()} />
              <OnScreenList
                items={[
                  { bullets: ROUND.ali, p: 1 },
                  { bullets: ROUND.exam, p: 1 },
                ]}
              />
            </div>
          )}
        </Phone>
        <Server style={{ opacity: serverIn, transform: `scale(${0.94 + 0.06 * serverIn})` }}>
          <StartVote at={R2_START} />
          {R2_ARRIVE.map((qi, i) => {
            const waiting = i === 0; // already there from round 1, in the same spot
            const a = waiting ? KEPT_SLOT : SLOT(i - 1);
            const b = SLOT(qi);
            const arrive = waiting ? 0 : 58 + (i - 1) * 16;
            const p = waiting ? 1 : spring({ frame: frame - arrive, fps, config: { damping: 14 } });
            const out = interpolate(frame, [R2_START + 22 + qi * 4, R2_START + 40 + qi * 4], [0, 1], { ...clamp, easing: (t) => t * t });
            return (
              <div
                key={qi}
                className={`absolute w-[380px] rounded-[var(--radius-card)] border-2 bg-surface p-5 text-[20px] leading-snug shadow-xl ${
                  waiting && shuffle < 0.5 ? "border-dashed border-line-strong" : "border-transparent"
                }`}
                style={{
                  left: a.x + (b.x - a.x) * shuffle + out * 1000,
                  top: a.y + (b.y - a.y) * shuffle - Math.sin(shuffle * Math.PI) * 50 * (i % 2 ? 1 : -1) + (1 - p) * -110,
                  opacity: (frame >= arrive ? Math.min(1, p * 2) : 0) * (1 - out),
                  rotate: `${(1 - Math.min(1, p)) * (i % 2 ? 10 : -10)}deg`,
                }}
              >
                {waiting && <KeptTag p={1 - shuffle}>Kept from round 1</KeptTag>}
                {ROUND2[qi]}
              </div>
            );
          })}
        </Server>
      </World>
      <Headline
        n={8}
        name="Round 2"
        beats={[
          { at: 0, title: "Round 2: the *same steps*", sub: "Round 1's approved questions stay up while students ask." },
          { at: 40, title: "The kept one is *still here*", sub: "New questions join it. Shuffled together, unseen." },
          { at: 140, title: "Vote on *new* ones only", sub: "The vote clears the screen: round 1's questions are deleted." },
          { at: 236, title: "One more *approved*", sub: "The other two are deleted, unseen." },
          { at: R2_NEXT - 6, title: "As many *rounds* as you like", sub: "You choose how many questions go on the screen each round." },
        ]}
        course={course ? "Each decision ε = 1 · the host sees the total · no cap: a new session would reset it anyway" : undefined}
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
