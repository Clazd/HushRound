"use client";

/**
 * The §10.5 component set. Every component that shows a number takes a
 * `Released` value (F8), never a plain number.
 */
import { TriangleAlert, Users, House } from "lucide-react";
import Link from "next/link";
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useMemo } from "react";
import { qrSvgWithLogo } from "@/lib/qr";
import type { Released } from "@/lib/privacy/release";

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

// ---------------------------------------------------------------- time

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- projector stage

/**
 * One screen, never scrolling, on any projector, laptop or tablet.
 * Landscape: QR on the left, `children` on the right. Portrait (a tablet held
 * upright): `children` on top, the QR filling the rest. Sizes follow the
 * screen (vmin).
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
  // No QR (joining closed): the board gets the whole screen.
  if (!qr) {
    return (
      <main className="relative flex h-dvh flex-col overflow-hidden p-[2.5vmin]" data-testid={testId}>
        <section className="flex min-h-0 flex-1 flex-col gap-[2vmin]">{children}</section>
      </main>
    );
  }
  return (
    <main
      className="relative grid h-dvh gap-[2.5vmin] overflow-hidden p-[2.5vmin] landscape:[grid-template-columns:minmax(0,var(--qr-share))_minmax(0,var(--rest-share))] portrait:grid-rows-[auto_minmax(0,1fr)]"
      style={{ ["--qr-share" as string]: `${qrShare}fr`, ["--rest-share" as string]: `${100 - qrShare}fr` }}
      data-testid={testId}
    >
      {qr}
      <section className="flex min-h-0 flex-col gap-[2vmin] portrait:order-first">{children}</section>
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

// ---------------------------------------------------------------- privacy check

export function PrivacyCheckCard({ original, bullets }: { original: string; bullets: string[] }) {
  return (
    <div className="space-y-3">
      <section className="rounded-[var(--radius-card)] bg-surface p-4" aria-label="Your words">
        <h3 className="mb-1 text-sm font-semibold text-fg-muted">Your words</h3>
        <p className="whitespace-pre-wrap text-fg-muted">{original}</p>
      </section>
      <section className="rounded-[var(--radius-card)] border-2 border-accent bg-raised p-4" aria-label="What the class will see">
        <h3 className="mb-2 text-sm font-semibold text-accent-text">What the class will see</h3>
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
