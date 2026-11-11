"use client";

/**
 * The §10.5 component set. Every component that shows a number takes a
 * `Released` value (F8), never a plain number.
 */
import {
  CircleHelp,
  CloudFog,
  Lightbulb,
  Scale,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
  type LucideIcon,
  Users,
  Check,
  CloudLightning,
  CloudSun,
  Moon,
  Sun,
  House,
} from "lucide-react";
import Link from "next/link";
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useMemo, useState } from "react";
import { qrSvgWithLogo } from "@/lib/qr";
import type { Released } from "@/lib/privacy/release";
import { type Tag, TAG_LABELS } from "@/lib/rewrite/types";

// ---------------------------------------------------------------- theme

export function ThemeRoot({ theme, children, className = "" }: { theme: "night" | "day"; children: ReactNode; className?: string }) {
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return (
    <div data-theme={theme} className={`min-h-dvh bg-bg text-fg ${className}`}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- buttons

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { size?: "md" | "lg"; full?: boolean };

export function PrimaryButton({ className = "", size = "md", full, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-button)] bg-accent px-6 font-heading font-bold text-on-accent transition-colors duration-150 hover:bg-accent-pressed active:bg-accent-pressed disabled:cursor-not-allowed disabled:opacity-60 ${
        size === "lg" ? "min-h-14 px-8 text-lg" : "text-base"
      } ${full ? "w-full" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ className = "", size = "md", full, children, ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-button)] border border-line-strong bg-transparent px-6 font-heading font-bold text-fg transition-colors duration-150 hover:bg-raised disabled:cursor-not-allowed disabled:opacity-60 ${
        size === "lg" ? "min-h-14 px-8 text-lg" : "text-base"
      } ${full ? "w-full" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

/** Way back to the home page, shown on every screen where a session or round has ended. */
export function HomeLink({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-button)] border border-line-strong px-6 font-heading font-bold text-fg transition-colors hover:bg-raised ${className}`}
      data-testid="back-home"
    >
      <House aria-hidden className="size-4" /> Back to home
    </Link>
  );
}

// ---------------------------------------------------------------- joined counter

/** "~23 joined": noisy, rounded, released in batches (§8.4). Never shows submissions. */
export function JoinedCounter({ joined, large = false }: { joined: Released | null; large?: boolean }) {
  const text = joined === null ? "Joining…" : joined.value === null ? "A few joined" : `${joined.display} joined`;
  return (
    <p className={`inline-flex items-center gap-2 tabular text-fg-muted ${large ? "text-[clamp(1.25rem,3.6vmin,2.5rem)]" : "text-sm"}`} data-testid="joined">
      <Users aria-hidden className={large ? "size-[1.1em]" : "size-4"} />
      <span>{text}</span>
    </p>
  );
}

// ---------------------------------------------------------------- timer ring

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Circular countdown. Screen readers hear it only at 1 minute and 10 seconds
 * left (§10.8), not every second. On the projector the ring scales with the
 * screen through the `--ring` size (set by ProjectorStage).
 */
export function TimerRing({
  remainingMs,
  totalMs,
  size = "phone",
  paused = false,
}: {
  remainingMs: number;
  totalMs: number;
  size?: "phone" | "projector";
  paused?: boolean;
}) {
  const projector = size === "projector";
  const px = projector ? 320 : 120;
  const stroke = projector ? 16 : 8;
  const r = (px - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0;
  const secs = Math.ceil(remainingMs / 1000);
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (secs === 60) setAnnounce("1 minute left");
    else if (secs === 10) setAnnounce("10 seconds left");
  }, [secs]);
  const dim = projector ? "var(--ring, 320px)" : `${px}px`;
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: dim, height: dim }}>
      <svg viewBox={`0 0 ${px} ${px}`} width="100%" height="100%" aria-hidden className="-rotate-90">
        <circle cx={px / 2} cy={px / 2} r={r} fill="none" stroke="var(--border-subtle)" strokeWidth={stroke} />
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 250ms linear" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <span
            className={`block font-heading font-bold tabular ${projector ? "leading-none" : "text-2xl"}`}
            style={projector ? { fontSize: "calc(var(--ring, 320px) * 0.28)" } : undefined}
            aria-hidden
          >
            {formatClock(remainingMs)}
          </span>
          {paused && (
            <span className={`block text-fg-muted ${projector ? "" : "text-xs"}`} style={projector ? { fontSize: "calc(var(--ring, 320px) * 0.09)" } : undefined}>
              Paused
            </span>
          )}
        </div>
      </div>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- projector stage

/**
 * One screen, never scrolling, on any projector, laptop or tablet.
 * Landscape: QR on the left, `children` on the right. Portrait (a tablet held
 * upright): `children` on top, the QR filling the rest. Sizes follow the
 * screen (vmin), and `--ring` sets the timer's size.
 */
export function ProjectorStage({
  qr,
  children,
  qrShare = 45,
  testId = "projector",
}: {
  qr: ReactNode;
  children: ReactNode;
  qrShare?: number;
  testId?: string;
}) {
  return (
    <main
      className="grid h-dvh gap-[2.5vmin] overflow-hidden p-[2.5vmin] [--ring:min(44vh,26vw)] landscape:[grid-template-columns:minmax(0,var(--qr-share))_minmax(0,var(--rest-share))] portrait:grid-rows-[auto_minmax(0,1fr)] portrait:[--ring:min(18vh,30vw)]"
      style={{ ["--qr-share" as string]: `${qrShare}fr`, ["--rest-share" as string]: `${100 - qrShare}fr` }}
      data-testid={testId}
    >
      {qr}
      <section className="flex min-h-0 flex-col gap-[3vmin] portrait:order-first">{children}</section>
    </main>
  );
}

/** Projector heading that scales with the screen. */
export const STAGE_H1 = "font-heading font-bold leading-[1.1] text-[clamp(1.75rem,6vmin,4.5rem)]";
/** Projector body text that scales with the screen. */
export const STAGE_TEXT = "text-[clamp(1.125rem,3.2vmin,2.25rem)]";

// ---------------------------------------------------------------- QR panel

/**
 * QR code generated in the browser (no third-party service), with the mark in
 * its centre and the text code under it. It grows to fill its grid cell and
 * always leaves room for the code.
 */
export function QRPanel({ url, code }: { url: string; code: string }) {
  const svg = useMemo(() => {
    try {
      return qrSvgWithLogo(url);
    } catch {
      return "";
    }
  }, [url]);
  return (
    <figure className="flex h-full min-h-0 flex-col items-center justify-center gap-[2vmin] rounded-[var(--radius-card)] bg-surface p-[3vmin] elevated" data-testid="qr-panel">
      <div className="grid min-h-0 w-full flex-1 place-items-center [container-type:size]">
        <div
          className="aspect-square rounded-xl bg-white p-[1.5vmin] [&>svg]:h-full [&>svg]:w-full"
          style={{ width: "min(100cqw, 100cqh)" }}
          role="img"
          aria-label={`QR code to join. Or go to ${url.replace(/^https?:\/\//, "").replace(/\/j\/.*/, "/join")} and enter code ${code}.`}
          data-testid="qr"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
      <figcaption className="shrink-0 text-center">
        <span className="block text-fg-muted text-[clamp(1rem,2.6vmin,1.75rem)]">Scan, or enter this code</span>
        <span className="block font-heading font-bold leading-tight tracking-[0.2em] tabular text-[clamp(2rem,7.5vmin,4.5rem)]" data-testid="join-code">
          {code}
        </span>
      </figcaption>
    </figure>
  );
}

// ---------------------------------------------------------------- comment box

export function CommentBox({
  label,
  value,
  onChange,
  maxLength = 1000,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  maxLength?: number;
}) {
  return (
    <label className="block">
      <span className="mb-2 block font-heading text-xl font-semibold">{label}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        rows={6}
        autoComplete="off"
        autoCorrect="on"
        spellCheck
        className="w-full resize-y rounded-[var(--radius-input)] border border-line-strong bg-raised p-4 text-base text-fg placeholder:text-fg-muted"
        placeholder="Be specific: which part, and why?"
      />
    </label>
  );
}

// ---------------------------------------------------------------- tags

export const TAG_ICONS: Record<Tag, LucideIcon> = {
  question: CircleHelp,
  confusion: CloudFog,
  suggestion: Lightbulb,
  praise: ThumbsUp,
  concern: ThumbsDown,
  mixed: Scale,
};

const TAG_COLOR: Record<Tag, string> = {
  question: "var(--tag-question)",
  confusion: "var(--tag-confusion)",
  suggestion: "var(--tag-suggestion)",
  praise: "var(--tag-praise)",
  concern: "var(--tag-concern)",
  mixed: "var(--tag-mixed)",
};

/** Coloured dot + icon + text label. Never colour alone (§10.8). */
export function TagChip({ tag, count, large = false }: { tag: Tag; count?: Released; large?: boolean }) {
  const Icon = TAG_ICONS[tag];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-line bg-surface font-medium ${
        large ? "px-4 py-1.5 text-2xl" : "px-3 py-1 text-sm"
      }`}
      style={{ color: TAG_COLOR[tag] }}
      data-testid={`tag-${tag}`}
    >
      <span aria-hidden className={`rounded-full ${large ? "size-3" : "size-2"}`} style={{ background: TAG_COLOR[tag] }} />
      <Icon aria-hidden className={large ? "size-6" : "size-4"} />
      <span>{TAG_LABELS[tag]}</span>
      {count && <span className="tabular border-l border-line pl-2 text-fg">{count.display}</span>}
    </span>
  );
}

// ---------------------------------------------------------------- privacy check

export function PrivacyCheckCard({ original, bullets }: { original: string; bullets: string[] }) {
  return (
    <div className="space-y-3">
      <section className="rounded-[var(--radius-card)] bg-surface p-4" aria-label="Your words">
        <h3 className="mb-1 text-sm font-semibold text-fg-muted">Your words</h3>
        <p className="whitespace-pre-wrap text-fg-muted">{original}</p>
      </section>
      <section className="rounded-[var(--radius-card)] border-2 border-accent bg-raised p-4" aria-label="What your professor sees">
        <h3 className="mb-2 text-sm font-semibold text-accent-text">What your professor sees</h3>
        <ul className="space-y-2" data-testid="preview-bullets">
          {bullets.map((b, i) => (
            <li key={i} className="flex gap-2 text-lg">
              <span aria-hidden className="mt-2.5 size-1.5 shrink-0 rounded-full bg-star" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function FlagBanner({
  phrase,
  reason,
  onGeneric,
  onEdit,
  removed = false,
}: {
  phrase: string;
  reason: string;
  onGeneric?: () => void;
  onEdit?: () => void;
  removed?: boolean;
}) {
  return (
    <div className="rounded-r-[var(--radius-input)] border-l-4 border-accent bg-surface p-4" role="note" data-testid="flag">
      <p className="flex items-start gap-2">
        <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-text" />
        <span>
          {removed ? (
            <>
              {reason}: <q className="font-semibold">{phrase}</q>.
            </>
          ) : (
            <>
              This might point to you: <q className="font-semibold">{phrase}</q>. <span className="text-fg-muted">({reason})</span>
            </>
          )}
        </span>
      </p>
      {!removed && (onGeneric || onEdit) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {onGeneric && (
            <SecondaryButton onClick={onGeneric} className="min-h-11 px-4 text-sm">
              Use generic version
            </SecondaryButton>
          )}
          {onEdit && (
            <SecondaryButton onClick={onEdit} className="min-h-11 px-4 text-sm">
              Edit
            </SecondaryButton>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- class voice & co-sign (used from Phase 2)

export function ClassVoiceCard({ statement, tag, count, large = false }: { statement: string; tag: Tag; count: Released; large?: boolean }) {
  return (
    <article className="rounded-[var(--radius-card)] bg-surface p-5 elevated">
      <p className={`font-heading font-semibold ${large ? "text-[40px] leading-tight" : "text-lg"}`}>{statement}</p>
      <div className="mt-3 flex items-center gap-3">
        <TagChip tag={tag} large={large} />
        <span className={`tabular text-fg-muted ${large ? "text-2xl" : "text-sm"}`}>{count.display}</span>
      </div>
    </article>
  );
}

export function CoSignToggle({ on, onToggle, used, max = 3 }: { on: boolean; onToggle: () => void; used: number; max?: number }) {
  const disabled = !on && used >= max;
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-pressed={on}
        onClick={onToggle}
        disabled={disabled}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-medium transition-colors ${
          on ? "border-accent bg-accent text-on-accent" : "border-line-strong text-fg"
        } disabled:opacity-50`}
      >
        {on && <Check aria-hidden className="size-4" />} I agree
      </button>
      <span className="text-sm text-fg-muted tabular">
        {used} of {max} used
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- weather

export type WeatherName = "clear" | "cloudy" | "stormy";

export function WeatherBackdrop({ weather }: { weather: WeatherName }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden sky-${weather}`}>
      {weather === "clear" && (
        <div
          className="absolute -right-40 -top-40 size-[720px] rounded-full opacity-25"
          style={{
            background: "repeating-conic-gradient(from 0deg, #FFFFFF 0deg 6deg, transparent 6deg 18deg)",
            animation: "hr-rays 90s linear infinite",
          }}
        />
      )}
      {weather !== "clear" &&
        [0, 1, 2].map((i) => (
          <div
            key={i}
            className="absolute h-40 w-[40vw] rounded-full bg-white/20 blur-2xl"
            style={{ top: `${8 + i * 22}%`, left: `${i * 28}%`, animation: `hr-drift ${28 + i * 9}s ease-in-out ${i}s infinite alternate` }}
          />
        ))}
      {weather === "stormy" && (
        <div
          className="absolute inset-0 opacity-15"
          style={{
            background: "repeating-linear-gradient(100deg, transparent 0 18px, #C9D3F2 18px 19px)",
            animation: "hr-rain 1.6s linear infinite alternate",
          }}
        />
      )}
    </div>
  );
}

const WEATHER_ICON: Record<WeatherName, LucideIcon> = { clear: Sun, cloudy: CloudSun, stormy: CloudLightning };

function WeatherIcon({ weather, large }: { weather: WeatherName; large: boolean }) {
  const Icon = WEATHER_ICON[weather];
  return <Icon aria-hidden strokeWidth={1.75} className={`shrink-0 ${large ? "size-20" : "size-10"}`} />;
}

export function WeatherHero({ weather, headline, large = false }: { weather: WeatherName; headline: string; large?: boolean }) {
  return (
    <section
      className={`relative overflow-hidden rounded-[var(--radius-card)] sky-${weather} ${large ? "p-10" : "p-6"}`}
      aria-label={`Classroom weather: ${weather}`}
      data-testid="weather-hero"
    >
      <WeatherBackdrop weather={weather} />
      <div className="relative flex items-center gap-4">
        <WeatherIcon weather={weather} large={large} />
        <div>
          <p className={`font-medium opacity-80 ${large ? "text-2xl" : "text-sm"}`}>The class mood</p>
          <h2 className={`font-heading font-bold ${large ? "text-[64px] leading-tight" : "text-2xl"}`}>{headline}</h2>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- states

export function BelowKNotice({ k, large = false, children }: { k: number; large?: boolean; children?: ReactNode }) {
  return (
    <section className={`mx-auto max-w-3xl rounded-[var(--radius-card)] bg-surface text-center ${large ? "p-16" : "p-8"}`} data-testid="below-k">
      <Moon aria-hidden className={`mx-auto mb-4 text-fg-muted ${large ? "size-16" : "size-10"}`} />
      <h2 className={`font-heading font-bold ${large ? "text-[64px] leading-tight" : "text-2xl"}`}>
        Not enough responses to show
      </h2>
      <p className={`mt-3 text-fg-muted ${large ? "text-3xl" : "text-base"}`}>
        Fewer than {k} people wrote, so nothing is shown and this round was deleted.
      </p>
      {children && <div className="mt-8">{children}</div>}
    </section>
  );
}

/** One identical button for every student (F3). */
export function ImDoneButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <PrimaryButton size="lg" full onClick={onClick} disabled={disabled} data-testid="im-done">
      I&apos;m done
    </PrimaryButton>
  );
}

// ---------------------------------------------------------------- starfield

/** Decorative night sky. Positions are fixed, so no star stands for any student. */
export function Starfield({ count = 60, className = "" }: { count?: number; className?: string }) {
  const stars = Array.from({ length: count }, (_, i) => {
    const x = (i * 73.13) % 100;
    const y = (i * 41.77 + (i % 7) * 9.1) % 100;
    const s = 1 + ((i * 13) % 3);
    return { x, y, s, d: (i % 9) * 0.7 };
  });
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {stars.map((st, i) => (
        <span
          key={i}
          className="absolute rounded-full bg-star"
          style={{
            left: `${st.x}%`,
            top: `${st.y}%`,
            width: st.s,
            height: st.s,
            opacity: 0.4,
            animation: `hr-twinkle ${4 + (i % 5)}s ease-in-out ${st.d}s infinite`,
          }}
        />
      ))}
    </div>
  );
}

export function NoiseNote({ className = "" }: { className?: string }) {
  return <p className={`text-sm text-fg-muted ${className}`}>Numbers are approximate, to protect privacy.</p>;
}
