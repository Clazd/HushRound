/**
 * Shared pieces of the demo, drawn with the app's own tokens, fonts and
 * components. Every size is in composition pixels (1600 × 900): the Player
 * scales the whole frame, so viewport units (vmin) are never used here.
 *
 * The frame has two layers: the "world" (Sara's phone, the projector, the
 * server), moved by a camera that zooms in on what matters, and a fixed
 * headline on the right that says it in a few words.
 */
import { Check, EyeOff, Megaphone, MessageCircleQuestion, Monitor, ThumbsDown, ThumbsUp, Users, X } from "lucide-react";
import { type CSSProperties, Fragment, type ReactNode, useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { LogoMark } from "@/components/Logo";
import { qrSvgWithLogo } from "@/lib/qr";
import { JOIN_CODE } from "./timeline";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** 0 → 1 over [start, start + len] frames, eased. */
export function useProgress(start: number, len = 15) {
  const frame = useCurrentFrame();
  return interpolate(frame, [start, start + len], [0, 1], { ...clamp, easing: easeOut });
}

/** A springy 0 → 1 (slight overshoot) that starts at `start`. */
export function usePop(start: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - start, fps, config: { damping: 13, mass: 0.7 } });
}

/** Fade + rise, for things that appear. */
export function appear(p: number, rise = 24): CSSProperties {
  return { opacity: Math.min(1, Math.max(0, p)), transform: `translateY(${(1 - p) * rise}px)` };
}

// ---------------------------------------------------------------- layout (world)

/** Sara's phone: the big thing on the left. 390 × 784 screen inside a 12 px bezel. */
export const PHONE = { x: 150, y: 40, w: 414, h: 808 };
/** The projector, drawn at 960 × 540 and shrunk to fit here. */
export const PROJ = { x: 700, y: 360, w: 760, h: 428 };
const PROJ_SCALE = PROJ.w / 960;
/** The server, which nobody sees. */
export const SERVER = { x: 660, y: 350, w: 860, h: 500 };

// ---------------------------------------------------------------- camera

export interface Shot {
  /** Frame where the move to this shot starts. */
  at: number;
  len?: number;
  /** Zoom. */
  s: number;
  /** The world point (fx, fy) is shown at the screen point (sx, sy). */
  fx: number;
  fy: number;
  sx?: number;
  sy?: number;
}

export const WIDE = { s: 1, fx: 800, fy: 450 } as const;
/** Close on the phone, kept in the left half so the headline stays clear. */
export const phoneShot = (fy: number, s = 1.45) => ({ s, fx: 357, fy, sx: 345, sy: 470 });
/** Close on the right-hand side (server or projector). */
export const rightShot = (s = 1.12) => ({ s, fx: 1090, fy: 600, sx: 1060, sy: 625 });

/** The world, moved by the camera. Shots blend into each other; a slow drift keeps it alive. */
export function World({ shots, children }: { shots: Shot[]; children: ReactNode }) {
  const frame = useCurrentFrame();
  const first = shots[0];
  let v = { s: first.s, fx: first.fx, fy: first.fy, sx: first.sx ?? first.fx, sy: first.sy ?? first.fy };
  for (const sh of shots.slice(1)) {
    const t = interpolate(frame, [sh.at, sh.at + (sh.len ?? 26)], [0, 1], { ...clamp, easing: easeInOut });
    v = {
      s: lerp(v.s, sh.s, t),
      fx: lerp(v.fx, sh.fx, t),
      fy: lerp(v.fy, sh.fy, t),
      sx: lerp(v.sx, sh.sx ?? sh.fx, t),
      sy: lerp(v.sy, sh.sy ?? sh.fy, t),
    };
  }
  const s = v.s * (1 + frame * 0.00005);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        transformOrigin: "0 0",
        transform: `translate(${v.sx - v.fx * s}px, ${v.sy - v.fy * s}px) scale(${s})`,
      }}
    >
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- headline (fixed)

export interface Beat {
  at: number;
  /** Words between *stars* are highlighted. */
  title: string;
  sub?: string;
}

/** The few words on the right: chapter number, a big title that comes in word by word, one short line. */
export function Headline({ n, name, beats, course }: { n: number; name: string; beats: Beat[]; course?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const beat = beats.findLast((b) => frame >= b.at) ?? beats[0];
  const local = frame - beat.at;
  const kicker = interpolate(frame, [0, 10], [0, 1], clamp);
  const sub = interpolate(local, [12, 26], [0, 1], { ...clamp, easing: easeOut });
  const pill = spring({ frame: frame - 22, fps, config: { damping: 14 } });

  let accent = false;
  const words = beat.title.split(" ").map((raw) => {
    if (raw.startsWith("*")) accent = true;
    const w = { text: raw.replace(/\*/g, ""), accent };
    if (raw.endsWith("*")) accent = false;
    return w;
  });

  return (
    <div className="absolute" style={{ left: 690, top: 60, width: 860 }}>
      <p className="font-heading text-xl font-bold tracking-wide text-accent" style={{ opacity: kicker }}>
        <span className="tabular">{String(n).padStart(2, "0")}</span>
        <span className="text-fg-muted"> / 07 · {name}</span>
      </p>
      <h2 data-testid="headline" className="mt-2 font-heading text-[64px] font-extrabold leading-[1.05] text-fg">
        {words.map((w, i) => {
          const p = spring({ frame: local - 2 - i * 3, fps, config: { damping: 15, mass: 0.6 } });
          return (
            <Fragment key={`${beat.at}-${i}`}>
              {i > 0 && " "}
              <span
                className={`inline-block ${w.accent ? "text-accent" : ""}`}
                style={{ opacity: Math.min(1, p), transform: `translateY(${(1 - p) * 46}px)` }}
              >
                {w.text}
              </span>
            </Fragment>
          );
        })}
      </h2>
      {beat.sub && (
        <p className="mt-3 text-[30px] leading-snug text-fg-muted" style={appear(sub, 14)}>
          {beat.sub}
        </p>
      )}
      {course && (
        <p
          className="mt-4 inline-block rounded-lg border border-accent/50 bg-[#0B1430] px-3 py-1.5 font-mono text-lg text-accent"
          style={{ opacity: Math.min(1, pill), transform: `scale(${0.85 + 0.15 * pill})`, transformOrigin: "left center" }}
          data-testid="course-tag"
        >
          {course}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- phone

/** A phone with the app's Night theme. Drawn at 414 × 808, then placed and scaled. */
export function PhoneShell({
  x,
  y,
  scale = 1,
  joined = true,
  children,
  style,
}: {
  x: number;
  y: number;
  scale?: number;
  joined?: boolean;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div style={{ position: "absolute", left: x, top: y, width: PHONE.w, height: PHONE.h, transformOrigin: "0 0", scale: String(scale), ...style }}>
      <div className="h-full rounded-[56px] p-[12px]" style={{ background: "#02040C", boxShadow: "0 0 0 2px #34446F, 0 40px 90px rgba(0,0,0,.55)" }}>
        <div data-theme="night" className="relative h-full overflow-hidden rounded-[44px] bg-bg text-fg">
          <div className="absolute left-1/2 top-2.5 z-30 h-7 w-28 -translate-x-1/2 rounded-full bg-black" />
          <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-bg px-6 pb-3 pt-12">
            <span className="inline-flex items-center gap-2 font-heading text-lg font-bold">
              <LogoMark size={26} /> HamsRound
            </span>
            {joined && (
              <span className="inline-flex items-center gap-1.5 text-sm text-fg-muted">
                <Users aria-hidden className="size-4" /> You&apos;re in
              </span>
            )}
          </div>
          <div className="absolute inset-x-0 bottom-0 top-[96px] px-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** Sara's phone, with her name under it. `lift` slides it up from below. */
export function Phone({ children, joined, lift = 0 }: { children: ReactNode; joined?: boolean; lift?: number }) {
  return (
    <>
      <PhoneShell x={PHONE.x} y={PHONE.y + lift} joined={joined}>
        {children}
      </PhoneShell>
      <p
        className="absolute text-center font-heading text-lg font-bold text-fg-muted"
        style={{ left: PHONE.x, top: PHONE.y + PHONE.h + 12 + lift, width: PHONE.w }}
      >
        Sara&apos;s phone
      </p>
    </>
  );
}

/** A ring that grows and fades: a finger tap. Centred on its parent unless x/y are given. */
export function TapRing({ at, x, y }: { at?: number; x?: number; y?: number }) {
  const frame = useCurrentFrame();
  if (at === undefined) return null;
  const t = frame - at;
  if (t < -8 || t > 20) return null;
  const scale = interpolate(t, [-8, 0, 20], [0.5, 1, 2.2], clamp);
  const opacity = interpolate(t, [-8, 0, 20], [0, 0.95, 0], clamp);
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute z-40 size-14 rounded-full border-4 border-accent"
      style={{
        left: x ?? "50%",
        top: y ?? "50%",
        transform: `translate(-50%, -50%) scale(${scale})`,
        opacity,
        background: "rgba(245,181,68,.28)",
      }}
    />
  );
}

/** How much a button dips when it is pressed at `at`. */
function usePress(at?: number) {
  const frame = useCurrentFrame();
  return at === undefined ? 1 : interpolate(frame, [at - 4, at, at + 9], [1, 0.9, 1], clamp);
}

/** A button as the app draws it, with a tap at `at`. */
export function Btn({ children, at, primary = false, className = "" }: { children: ReactNode; at?: number; primary?: boolean; className?: string }) {
  const press = usePress(at);
  return (
    <span
      className={`relative flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-button)] px-4 font-heading text-lg font-bold ${
        primary ? "bg-accent text-on-accent" : "border border-line-strong"
      } ${className}`}
      style={{ transform: `scale(${press})` }}
    >
      {children}
      <TapRing at={at} />
    </span>
  );
}

export type Vote = "a" | "d" | "s";

/** The vote buttons as the phone shows them. `chosen` lights one up, tapped at `at`. */
export function VoteRow({ chosen, at }: { chosen?: Vote; at?: number }) {
  const press = usePress(at);
  const btn = (v: Vote, label: string, Icon: typeof ThumbsUp) => (
    <span
      className={`relative inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-button)] border text-[15px] font-semibold ${
        chosen === v ? "border-accent bg-accent text-on-accent" : "border-line-strong"
      }`}
      style={chosen === v ? { transform: `scale(${press})` } : undefined}
    >
      <Icon aria-hidden className="size-4" /> {label}
      {chosen === v && <TapRing at={at} />}
    </span>
  );
  return (
    <div className="flex gap-2">
      {btn("a", "Agree", ThumbsUp)}
      {btn("d", "Disagree", ThumbsDown)}
      {btn("s", "Skip", X)}
    </div>
  );
}

export function SectionTitle({ icon = "q", children }: { icon?: "q" | "screen"; children: ReactNode }) {
  const Icon = icon === "q" ? MessageCircleQuestion : Megaphone;
  return (
    <h3 className="mb-3 flex items-center gap-2 font-heading text-xl font-bold">
      <Icon aria-hidden className="size-5" /> {children}
    </h3>
  );
}

// ---------------------------------------------------------------- projector

export function QrImage({ url, size }: { url: string; size: number }) {
  const svg = useMemo(() => {
    try {
      return qrSvgWithLogo(url);
    } catch {
      return "";
    }
  }, [url]);
  return (
    <div
      className="rounded-xl bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

export type ProjStage = "ask" | "vote" | "results";

const PROJ_STEPS = [
  { key: "ask", label: "Ask", icon: MessageCircleQuestion },
  { key: "vote", label: "Vote", icon: ThumbsUp },
  { key: "results", label: "On screen", icon: Megaphone },
] as const;

const NOW_TEXT: Record<ProjStage, { title: string; sub: string }> = {
  ask: { title: "Students are asking", sub: "Questions wait unseen until the vote." },
  vote: { title: "The class is voting", sub: "Same questions on every phone. No counts." },
  results: { title: "Round 1 results", sub: "Only approved questions reach the screen." },
};

export interface ProjItem {
  bullets: readonly string[];
  style?: CSSProperties;
  /** Ring and "New" badge: approved in the round that just ended. */
  fresh?: boolean;
}

/**
 * The professor's projector as the app draws it (Day theme): the QR code on the
 * left; on the right the round's stage (Ask → Vote → On screen), a card that
 * says what is happening now, and the three places for approved questions.
 */
export function Projector({
  joinUrl,
  joined,
  stage = "ask",
  round = 1,
  title,
  sub,
  action,
  items = [],
  stepT = 1,
  style,
}: {
  joinUrl: string;
  joined: string;
  stage?: ProjStage;
  round?: number;
  title?: string;
  sub?: string;
  /** The card's button (Start vote, Next round) or the countdown ring. */
  action?: ReactNode;
  items?: ProjItem[];
  /** 0 → 1: how far the stage bar has moved on to `stage`. */
  stepT?: number;
  style?: CSSProperties;
}) {
  const at = PROJ_STEPS.findIndex((s) => s.key === stage);
  const text = NOW_TEXT[stage];
  const NowIcon = PROJ_STEPS[at].icon;
  return (
    <div className="absolute" style={{ left: PROJ.x, top: PROJ.y, width: PROJ.w, height: PROJ.h, ...style }}>
      <div style={{ width: 960, height: 540, scale: String(PROJ_SCALE), transformOrigin: "0 0" }}>
        <div className="h-full rounded-[22px] p-[12px]" style={{ background: "#1A2238", boxShadow: "0 40px 90px rgba(0,0,0,.5)" }}>
          <div
            data-theme="day"
            className="grid h-full grid-cols-[262px_1fr] gap-4 overflow-hidden rounded-[12px] p-4 text-fg"
            style={{ background: "radial-gradient(460px 280px at 100% 0%, rgba(245,181,68,.18), transparent 70%), var(--bg)" }}
          >
            <figure className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] bg-surface p-4 shadow-md">
              <QrImage url={joinUrl} size={214} />
              <figcaption className="text-center">
                <span className="block text-sm text-fg-muted">Scan, or enter this code</span>
                <span className="block font-heading text-[32px] font-bold tracking-[0.16em] tabular">{JOIN_CODE}</span>
              </figcaption>
            </figure>
            <section className="flex min-h-0 flex-col gap-2.5">
              <header className="flex items-center gap-2.5">
                <LogoMark size={26} />
                <span className="font-heading text-lg font-bold">HamsRound</span>
                <span className="rounded-full bg-fg px-2.5 py-0.5 font-heading text-sm font-bold text-bg tabular">Round {round}</span>
                <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-0.5 text-sm text-fg-muted shadow-sm tabular">
                  <Users aria-hidden className="size-4" /> {joined}
                </span>
              </header>
              <ol className="flex items-center gap-2">
                {PROJ_STEPS.map((st, i) => {
                  const current = i === at;
                  const done = i < at;
                  const lit = current ? stepT > 0.5 : done;
                  const Icon = done ? Check : st.icon;
                  return (
                    <Fragment key={st.key}>
                      {i > 0 && (
                        <li aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                          <span className="block h-full rounded-full bg-accent" style={{ width: `${(i < at ? 1 : i === at ? stepT : 0) * 100}%` }} />
                        </li>
                      )}
                      <li
                        className="flex items-center gap-1.5 rounded-full px-3 py-1 font-heading text-[15px] font-bold shadow-sm"
                        style={{
                          background: current && lit ? "var(--accent)" : "var(--surface)",
                          color: current && lit ? "var(--on-accent)" : done ? "var(--text)" : "var(--text-muted)",
                          transform: `scale(${current ? 1 + 0.1 * Math.sin(Math.min(1, Math.max(0, (stepT - 0.5) * 2)) * Math.PI) : 1})`,
                        }}
                      >
                        <Icon aria-hidden className="size-4" />
                        {st.label}
                      </li>
                    </Fragment>
                  );
                })}
              </ol>
              <div className="flex items-center gap-4 rounded-[18px] bg-surface p-3.5 shadow-lg">
                <span className="grid size-14 shrink-0 place-items-center rounded-full bg-accent/20 text-accent-text">
                  <NowIcon aria-hidden className="size-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-accent-text">Now</p>
                  <p className="font-heading text-[26px] font-bold leading-tight">{title ?? text.title}</p>
                  <p className="text-[15px] text-fg-muted">{sub ?? text.sub}</p>
                </div>
                {action}
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 font-heading text-[15px] font-bold">
                <Megaphone aria-hidden className="size-4 text-accent-text" /> Approved by the class
                <span className="ml-auto font-semibold text-fg-muted tabular">{items.length} / 3</span>
              </p>
              <ol className="grid min-h-0 flex-1 grid-rows-3 gap-2">
                {[0, 1, 2].map((i) => {
                  const it = items[i];
                  if (!it) {
                    return (
                      <li key={i} className="flex items-center gap-2.5 rounded-[var(--radius-card)] border-2 border-dashed border-line-strong px-3 text-[15px] text-fg-muted">
                        <span className="grid size-7 place-items-center rounded-full border-2 border-dashed border-line-strong font-heading text-sm font-bold">{i + 1}</span>
                        {i === items.length ? "Waiting for the class to approve a question" : ""}
                      </li>
                    );
                  }
                  return (
                    <li
                      key={i}
                      className="relative flex min-h-0 items-center gap-2.5 overflow-hidden rounded-[var(--radius-card)] bg-surface pl-4 pr-3 shadow-md"
                      style={{ boxShadow: it.fresh ? "0 0 0 3px rgba(31,140,92,.55)" : undefined, ...it.style }}
                    >
                      <span className="absolute inset-y-0 left-0 w-1.5 bg-accent" />
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent font-heading text-sm font-bold text-on-accent">{i + 1}</span>
                      <div className="min-w-0 flex-1 leading-snug">
                        {it.bullets.map((b) => (
                          <p key={b} className="text-[18px] font-medium">
                            {b}
                          </p>
                        ))}
                      </div>
                      {it.fresh && <span className="shrink-0 rounded-full bg-tag-praise px-2 py-0.5 text-xs font-bold text-white">New</span>}
                    </li>
                  );
                })}
              </ol>
              <div className="flex items-center gap-4 rounded-[var(--radius-card)] bg-surface px-3 py-1.5 text-xs shadow-sm">
                <MiniSwitch label="Students can join" />
                <MiniSwitch label="New questions" />
                <span className="ml-auto text-fg-muted">End session</span>
              </div>
            </section>
          </div>
        </div>
      </div>
      <p className="absolute inset-x-0 flex items-center justify-center gap-2 font-heading text-lg font-bold text-fg-muted" style={{ top: PROJ.h + 14 }}>
        <Monitor aria-hidden className="size-5" /> The professor&apos;s projector
      </p>
    </div>
  );
}

function MiniSwitch({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-medium">
      <span className="relative h-4 w-7 rounded-full bg-tag-praise">
        <span className="absolute right-0.5 top-0.5 size-3 rounded-full bg-white" />
      </span>
      {label}
    </span>
  );
}

/** The projector card's main button (Start vote, End vote now), tapped at `at`. */
export function ProjButton({ children, at, quiet = false }: { children: ReactNode; at?: number; quiet?: boolean }) {
  const press = usePress(at);
  return (
    <span
      className={`relative inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full px-5 font-heading text-lg font-bold shadow-md ${
        quiet ? "border border-line-strong bg-surface" : "bg-accent text-on-accent"
      }`}
      style={{ transform: `scale(${press})` }}
    >
      {children}
      <TapRing at={at} />
    </span>
  );
}

/** The vote's countdown ring, as the projector shows it. `left` goes 1 → 0. */
export function ProjRing({ left, label }: { left: number; label: string }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative grid size-16 shrink-0 place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx={50} cy={50} r={r} fill="none" stroke="var(--border-subtle, #ddd)" strokeWidth={9} />
        <circle cx={50} cy={50} r={r} fill="none" stroke="var(--accent)" strokeWidth={9} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - left)} />
      </svg>
      <span className="relative font-heading text-sm font-bold tabular">{label}</span>
    </span>
  );
}

// ---------------------------------------------------------------- server

/** The server's side, which nobody sees: a dark box with a dashed edge. */
export function Server({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      data-theme="night"
      className="absolute rounded-[28px] border-2 border-dashed border-line-strong text-fg"
      style={{ left: SERVER.x, top: SERVER.y, width: SERVER.w, height: SERVER.h, background: "rgba(3,6,16,.78)", ...style }}
    >
      <p className="absolute left-6 top-5 inline-flex items-center gap-2 font-heading text-lg font-bold text-fg-muted">
        <EyeOff aria-hidden className="size-5" /> Server · nobody sees this
      </p>
      {children}
    </div>
  );
}
