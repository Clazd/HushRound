import { useId } from "react";

/**
 * The HushRound mark: a round (the class) with an H inside it (two people,
 * both unseen), joined by an amber wave: a voice that crosses from one to the
 * other. With `animated`, the wave flows from left to right; reduced motion
 * stops it (globals.css). Self-hosted SVG.
 */

// One period of the wave is 14 units; the path is 4 periods long, so shifting
// it by exactly one period loops without a seam.
const PERIOD = 14;
const WAVE = `M5 32 q ${PERIOD / 4} -12 ${PERIOD / 2} 0 t ${PERIOD / 2} 0 t ${PERIOD / 2} 0 t ${PERIOD / 2} 0 t ${PERIOD / 2} 0 t ${PERIOD / 2} 0 t ${PERIOD / 2} 0 t ${PERIOD / 2} 0`;

export function LogoMark({ size = 32, className = "", animated = false }: { size?: number; className?: string; animated?: boolean }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden focusable="false">
      <defs>
        <mask id={`m${id}`} maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">
          <rect x="19" y="18" width="26" height="28" fill="#fff" />
        </mask>
      </defs>
      {/* On navy pages the round lifts a step so it stays visible (--logo-round). */}
      <circle cx="32" cy="32" r="31" style={{ fill: "var(--logo-round, #0B1430)" }} />
      <rect x="19" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <rect x="37" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <g mask={`url(#m${id})`}>
        <path
          d={WAVE}
          fill="none"
          stroke="#F5B544"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={animated ? "hr-wave" : undefined}
        />
      </g>
    </svg>
  );
}

export function Wordmark({ size = 28, animated = false }: { size?: number; animated?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-heading font-bold tracking-tight" style={{ fontSize: size * 0.72 }}>
      <LogoMark size={size} animated={animated} />
      HushRound
    </span>
  );
}
