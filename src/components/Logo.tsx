"use client";

import { useEffect, useState } from "react";

/**
 * The HushRound mark: a round (the class) with an H inside it (two people,
 * both unseen), joined by an amber wave that is strongest at the speaker and
 * smaller towards the listener: a voice, hushed as it crosses.
 *
 * With `animated`, the wave talks: its height jumps in an uneven, speech-like
 * rhythm and flips like a vibrating sound. SMIL, so it works in every browser,
 * including Safari; it is left out for people who ask for reduced motion.
 */

/** The wave with its heights scaled by `f` (1 = the resting logo; negative flips it). */
function wave(f: number) {
  const y = (a: number) => +(32 + a * f).toFixed(2);
  return `M18.5 32 C20.5 ${y(-7.5)} 24 ${y(-7.5)} 26 32 C28 ${y(6)} 31 ${y(6)} 33 32 C34.5 ${y(-3.5)} 36.5 ${y(-3.5)} 38 32 C39.5 ${y(2)} 42 ${y(2)} 45.5 32`;
}

const REST = wave(1);
// One "sentence": loud and soft syllables, with a short pause near the end.
const VOICE = [1, -0.55, 0.85, -0.3, 0.65, -0.95, 0.4, -0.7, 0.15, 0.1, 0.9, -0.45, 1];
const VALUES = VOICE.map(wave).join(";");
const KEY_TIMES = VOICE.map((_, i) => (i / (VOICE.length - 1)).toFixed(3)).join(";");
const SPLINES = VOICE.slice(1)
  .map(() => "0.45 0 0.55 1")
  .join(";");

function useMotionAllowed() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setOk(!q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  return ok;
}

export function LogoMark({ size = 32, className = "", animated = false }: { size?: number; className?: string; animated?: boolean }) {
  const motion = useMotionAllowed();
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden focusable="false">
      {/* On navy pages the round lifts a step so it stays visible (--logo-round). */}
      <circle cx="32" cy="32" r="31" style={{ fill: "var(--logo-round, #0B1430)" }} />
      <rect x="19" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <rect x="37" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <path d={REST} fill="none" stroke="#F5B544" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        {animated && motion && (
          <animate attributeName="d" dur="1.1s" repeatCount="indefinite" values={VALUES} keyTimes={KEY_TIMES} calcMode="spline" keySplines={SPLINES} />
        )}
      </path>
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
