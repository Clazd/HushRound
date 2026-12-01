/**
 * Shared pieces of the demo, drawn with the app's own tokens, fonts and
 * components. Every size is in composition pixels (1600 × 900): the Player
 * scales the whole frame, so viewport units (vmin) are never used here.
 */
import { Megaphone, MessageCircleQuestion, ThumbsDown, ThumbsUp, Users, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { LogoMark } from "@/components/Logo";
import { qrSvgWithLogo } from "@/lib/qr";
import { JOIN_CODE } from "./timeline";

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** 0 → 1 over [start, start + len] frames, eased. */
export function useProgress(start: number, len = 15) {
  const frame = useCurrentFrame();
  return interpolate(frame, [start, start + len], [0, 1], { ...clamp, easing: (t) => 1 - (1 - t) ** 3 });
}

/** A gentle spring that starts at `start`. */
export function usePop(start: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - start, fps, config: { damping: 200 } });
}

/** Fade + small rise, for things that appear. */
export function appear(p: number, rise = 16): CSSProperties {
  return { opacity: p, transform: `translateY(${(1 - p) * rise}px)` };
}

// ---------------------------------------------------------------- layout

export const PHONE = { x: 80, y: 92, w: 360, h: 756 };
export const STAGE = { x: 540, y: 92, w: 980, h: 552 };
export const CAPTION = { x: 540, y: 672, w: 980, h: 176 };

export function Box({ at, children, style }: { at: { x: number; y: number; w: number; h: number }; children: ReactNode; style?: CSSProperties }) {
  return <div style={{ position: "absolute", left: at.x, top: at.y, width: at.w, height: at.h, ...style }}>{children}</div>;
}

/** Small label above the phone and the right-hand stage. */
export function Label({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div className="font-heading text-lg font-bold text-fg-muted" style={{ position: "absolute", left: x, top: y }}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- phone

/** Sara's phone: the app's Night theme in a phone body. `scroll` moves the content up (px). */
export function Phone({ children, joined = true, scroll = 0 }: { children: ReactNode; joined?: boolean; scroll?: number }) {
  return (
    <Box at={PHONE}>
      <div className="h-full rounded-[48px] p-[10px]" style={{ background: "#050A1C", boxShadow: "0 0 0 2px #2C3A63" }}>
        <div data-theme="night" className="relative h-full overflow-hidden rounded-[38px] bg-bg text-fg">
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-bg px-5 pb-3 pt-5">
            <span className="inline-flex items-center gap-2 font-heading text-base font-bold">
              <LogoMark size={24} /> HamsRound
            </span>
            {joined && (
              <span className="inline-flex items-center gap-1.5 text-sm text-fg-muted">
                <Users aria-hidden className="size-4" /> You&apos;re in
              </span>
            )}
          </div>
          <div className="px-5 pt-[68px]" style={{ transform: `translateY(${-scroll}px)` }}>
            {children}
          </div>
        </div>
      </div>
    </Box>
  );
}

/** The vote buttons as the phone shows them. `chosen` lights one up. */
export function VoteRow({ chosen, small = false }: { chosen?: "a" | "d" | "s"; small?: boolean }) {
  const btn = (v: "a" | "d" | "s", label: string, Icon: typeof ThumbsUp) => (
    <span
      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-button)] border font-semibold ${small ? "min-h-6 text-[9px]" : "min-h-10 text-sm"} ${
        chosen === v ? "border-accent bg-accent text-on-accent" : "border-line-strong"
      }`}
    >
      <Icon aria-hidden className={small ? "size-2.5" : "size-4"} /> {label}
    </span>
  );
  return (
    <div className={`flex ${small ? "gap-1" : "gap-2"}`}>
      {btn("a", "Agree", ThumbsUp)}
      {btn("d", "Disagree", ThumbsDown)}
      {btn("s", "Skip", X)}
    </div>
  );
}

export function SectionTitle({ icon = "q", children }: { icon?: "q" | "screen"; children: ReactNode }) {
  const Icon = icon === "q" ? MessageCircleQuestion : Megaphone;
  return (
    <h3 className="mb-2 flex items-center gap-2 font-heading text-lg font-bold">
      <Icon aria-hidden className="size-5" /> {children}
    </h3>
  );
}

/** A finger tap: a ring that grows and fades around (x, y) inside its parent. */
export function Tap({ x, y, at }: { x: number; y: number; at: number }) {
  const frame = useCurrentFrame();
  const t = frame - at;
  if (t < -6 || t > 18) return null;
  const scale = interpolate(t, [-6, 0, 18], [0.6, 1, 1.8], clamp);
  const opacity = interpolate(t, [-6, 0, 18], [0, 0.9, 0], clamp);
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute z-20 rounded-full border-4 border-accent"
      style={{ left: x - 22, top: y - 22, width: 44, height: 44, transform: `scale(${scale})`, opacity, background: "rgba(245,181,68,.25)" }}
    />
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

/** The professor's projector: the app's Day theme, QR on the left, the board on the right (960 × 540 inside). */
export function Projector({ joinUrl, joined, status, children }: { joinUrl: string; joined: string; status?: string; children: ReactNode }) {
  return (
    <div className="rounded-[20px] p-[10px]" style={{ width: STAGE.w, height: STAGE.h, background: "#1A2238" }}>
      <div data-theme="day" className="grid h-full grid-cols-[300px_1fr] gap-5 overflow-hidden rounded-[12px] bg-bg p-5 text-fg">
        <figure className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] bg-surface p-4">
          <QrImage url={joinUrl} size={230} />
          <figcaption className="text-center">
            <span className="block text-sm text-fg-muted">Scan, or enter this code</span>
            <span className="block font-heading text-4xl font-bold tracking-[0.2em] tabular">{JOIN_CODE}</span>
          </figcaption>
        </figure>
        <section className="flex min-h-0 flex-col gap-4">
          <h2 className="font-heading text-4xl font-bold leading-tight">Approved by the class</h2>
          <div className="min-h-0 flex-1">{children}</div>
          <div className="flex items-center justify-between gap-4 text-lg text-fg-muted">
            <span className="inline-flex items-center gap-2 tabular">
              <Users aria-hidden className="size-5" /> {joined}
            </span>
            <span>{status}</span>
          </div>
        </section>
      </div>
    </div>
  );
}

/** One approved question on the board, as GateBoard draws it. */
export function ApprovedCard({ bullets, percent, style }: { bullets: string[]; percent: string; style?: CSSProperties }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-4" style={style}>
      <p className="flex items-center gap-2 text-sm font-semibold text-fg-muted">
        <Megaphone aria-hidden className="size-4" /> The class asks
      </p>
      {bullets.map((b) => (
        <p key={b} className="text-2xl leading-snug">
          {b}
        </p>
      ))}
      <p className="mt-1 tabular text-lg text-fg-muted">{percent} agree</p>
    </div>
  );
}

export const EMPTY_BOARD = "Scan to ask and vote. Questions the class agrees with appear here.";

/** The projector shrunk into a corner, so you can see it stays empty while things happen elsewhere. */
export function MiniProjector({ joinUrl, children, status, note }: { joinUrl: string; children?: ReactNode; status?: string; note: string }) {
  const scale = 0.34;
  return (
    <div className="absolute right-5 top-5 rounded-[var(--radius-card)] bg-raised p-3" style={{ width: STAGE.w * scale + 24 }}>
      <p className="mb-2 text-sm font-semibold text-fg-muted">{note}</p>
      <div style={{ width: STAGE.w * scale, height: STAGE.h * scale, overflow: "hidden" }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <Projector joinUrl={joinUrl} joined="~28 joined" status={status}>
            {children ?? <p className="text-xl text-fg-muted">{EMPTY_BOARD}</p>}
          </Projector>
        </div>
      </div>
    </div>
  );
}

/** The server's side, which nobody sees: a dark panel with a dashed edge. */
export function ServerPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div data-theme="night" className="relative h-full rounded-[20px] border-2 border-dashed border-line-strong bg-bg p-6 text-fg">
      <p className="font-heading text-2xl font-bold">{title}</p>
      <p className="text-base text-fg-muted">On the server. Neither the professor nor the class can see this part.</p>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- captions

/** The caption under the stage: what is happening, in plain words, and (course view) the technique. */
export function Caption({ n, title, children, course }: { n: number; title: string; children: ReactNode; course?: string }) {
  const p = useProgress(4, 12);
  return (
    <Box at={CAPTION}>
      <div data-theme="day" className="flex h-full gap-5 rounded-[var(--radius-card)] bg-surface p-5 text-fg" style={appear(p, 8)}>
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0B1430] font-heading text-xl font-bold text-accent">{n}</span>
        <div className="min-w-0">
          <p className="font-heading text-2xl font-bold">{title}</p>
          <p className="mt-1 text-lg leading-snug text-fg-muted">{children}</p>
          {course && (
            <p className="mt-2 inline-block rounded-md bg-[#0B1430] px-3 py-1 font-mono text-sm text-accent" data-testid="course-tag">
              {course}
            </p>
          )}
        </div>
      </div>
    </Box>
  );
}
