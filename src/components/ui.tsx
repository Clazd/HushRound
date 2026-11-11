"use client";

/**
 * The §10.5 component set. Every component that shows a number takes a
 * `Released` value (F8), never a plain number.
 */
import {
  CircleHelp,
  CloudFog,
  Lightbulb,
  Lock,
  Scale,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
  type LucideIcon,
  Users,
  Check,
  Moon,
  House,
  Shuffle,
  Trash2,
  UserX,
} from "lucide-react";
import Link from "next/link";
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useMemo, useState } from "react";
import { qrSvgWithLogo } from "@/lib/qr";
import type { Released } from "@/lib/privacy/release";
import { type Tag, TAG_LABELS } from "@/lib/rewrite/types";

export const TRUST_LINE = "No names · Mixed with everyone · Deleted tonight";
/** Sealed sessions keep data longer (§9), so they get their own, accurate line. */
export const SEALED_TRUST_LINE = "No names · Locked until grades are out";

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
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-accent px-6 font-heading font-semibold text-on-accent transition-colors duration-150 hover:bg-accent-pressed active:bg-accent-pressed disabled:cursor-not-allowed disabled:opacity-60 ${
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
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line-strong bg-transparent px-6 font-heading font-semibold text-fg transition-colors duration-150 hover:bg-raised disabled:cursor-not-allowed disabled:opacity-60 ${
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
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line-strong px-6 font-heading font-semibold text-fg transition-colors hover:bg-raised ${className}`}
      data-testid="back-home"
    >
      <House aria-hidden className="size-4" /> Back to home
    </Link>
  );
}

// ---------------------------------------------------------------- trust line

const TRUST_ICONS: [RegExp, LucideIcon][] = [
  [/name/i, UserX],
  [/mixed/i, Shuffle],
  [/deleted/i, Trash2],
  [/locked|sealed/i, Lock],
];

/** The three promises, each with its own icon (no box around them, so it never looks like an empty field). */
export function TrustLine({ large = false, text = TRUST_LINE }: { large?: boolean; text?: string }) {
  const items = text.split(" · ");
  return (
    <ul
      className={`flex flex-wrap items-center gap-x-5 gap-y-1 text-fg-muted ${large ? "text-2xl" : "text-sm"}`}
      aria-label="Your privacy"
      data-testid="trust-line"
    >
      {items.map((item) => {
        const Icon = TRUST_ICONS.find(([re]) => re.test(item))?.[1] ?? Lock;
        return (
          <li key={item} className="inline-flex items-center gap-1.5">
            <Icon aria-hidden className={`shrink-0 text-accent-text ${large ? "size-6" : "size-4"}`} />
            <span>{item}</span>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------- joined counter

/** "~23 joined": noisy, rounded, released in batches (§8.4). Never shows submissions. */
export function JoinedCounter({ joined, large = false }: { joined: Released | null; large?: boolean }) {
  const text = joined === null ? "Joining…" : joined.value === null ? "A few joined" : `${joined.display} joined`;
  return (
    <p className={`inline-flex items-center gap-2 tabular text-fg-muted ${large ? "text-3xl" : "text-sm"}`} data-testid="joined">
      <Users aria-hidden className={large ? "size-8" : "size-4"} />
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
 * left (§10.8), not every second.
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
  const px = size === "projector" ? 320 : 120;
  const stroke = size === "projector" ? 14 : 8;
  const r = (px - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 0;
  const secs = Math.ceil(remainingMs / 1000);
  const [announce, setAnnounce] = useState("");
  useEffect(() => {
    if (secs === 60) setAnnounce("1 minute left");
    else if (secs === 10) setAnnounce("10 seconds left");
  }, [secs]);
  return (
    <div className="relative inline-grid place-items-center" style={{ width: px, height: px }}>
      <svg width={px} height={px} aria-hidden className="-rotate-90">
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
            className={`block font-heading font-bold tabular ${size === "projector" ? "text-[96px] leading-none" : "text-2xl"}`}
            aria-hidden
          >
            {formatClock(remainingMs)}
          </span>
          {paused && <span className={`block text-fg-muted ${size === "projector" ? "text-3xl" : "text-xs"}`}>Paused</span>}
        </div>
      </div>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------- QR panel

/** QR code generated in the browser (no third-party service), with the mark in its centre and the text code under it. */
export function QRPanel({ url, code }: { url: string; code: string }) {
  const svg = useMemo(() => {
    try {
      return qrSvgWithLogo(url);
    } catch {
      return "";
    }
  }, [url]);
  return (
    <figure className="flex h-full flex-col items-center justify-center gap-6 rounded-[var(--radius-card)] bg-surface p-8 elevated" data-testid="qr-panel">
      <div
        className="aspect-square h-[min(56vh,100%)] max-h-[56vh] min-h-[45vh] rounded-xl bg-white p-3 [&>svg]:h-full [&>svg]:w-full"
        role="img"
        aria-label={`QR code to join. Or go to ${url.replace(/^https?:\/\//, "").replace(/\/j\/.*/, "/join")} and enter code ${code}.`}
        data-testid="qr"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <figcaption className="text-center">
        <span className="block text-2xl text-fg-muted">Scan, or enter this code</span>
        <span className="font-heading text-6xl font-bold tracking-[0.2em] tabular" data-testid="join-code">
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
      {count && <span className="tabular">· {count.display}</span>}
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

const WEATHER_ICON: Record<WeatherName, string> = { clear: "☀️", cloudy: "⛅", stormy: "⛈️" };

export function WeatherHero({ weather, headline, large = false }: { weather: WeatherName; headline: string; large?: boolean }) {
  return (
    <section
      className={`relative overflow-hidden rounded-[var(--radius-card)] sky-${weather} ${large ? "p-10" : "p-6"}`}
      aria-label={`Classroom weather: ${weather}`}
      data-testid="weather-hero"
    >
      <WeatherBackdrop weather={weather} />
      <div className="relative flex items-center gap-4">
        <span aria-hidden className={large ? "text-7xl" : "text-4xl"}>
          {WEATHER_ICON[weather]}
        </span>
        <div>
          <p className={`font-semibold uppercase tracking-wider opacity-80 ${large ? "text-2xl" : "text-xs"}`}>Classroom weather</p>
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
