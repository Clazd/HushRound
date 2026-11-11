import React from "react";
import { Easing, interpolate, random } from "remotion";
import { C } from "./theme";

/**
 * The HushRound mark lives on a 64-unit grid: a round (the class), two stems
 * (two people), and an amber wave between them (a voice).
 */
export const STEM_L = { x: 19, y: 15, w: 8, h: 34 };
export const STEM_R = { x: 37, y: 15, w: 8, h: 34 };

/** The B wave: strongest at the speaker, smaller towards the listener. `f` scales its height (negative flips it). */
export function wavePath(f: number): string {
  const y = (a: number) => +(32 + a * f).toFixed(2);
  return `M18.5 32 C20.5 ${y(-7.5)} 24 ${y(-7.5)} 26 32 C28 ${y(6)} 31 ${y(6)} 33 32 C34.5 ${y(-3.5)} 36.5 ${y(-3.5)} 38 32 C39.5 ${y(2)} 42 ${y(2)} 45.5 32`;
}

const easeInOut = Easing.inOut(Easing.cubic);

/**
 * The talking wave, as in the app: every swing goes the other way with a new
 * height (sometimes a quiet one), 7–10 frames each. Seeded, so renders repeat.
 */
export function voiceFactor(frame: number, seed = "voice"): number {
  let from = 1;
  let start = 0;
  for (let i = 0; i < 10_000; i++) {
    const dur = 7 + Math.floor(random(`${seed}-d-${i}`) * 4);
    const dir = from > 0 ? -1 : 1;
    const quiet = random(`${seed}-q-${i}`) < 0.15;
    const r = random(`${seed}-a-${i}`);
    const to = dir * (quiet ? 0.1 + r * 0.15 : 0.35 + r * 0.65);
    if (frame < start + dur) return from + (to - from) * easeInOut((frame - start) / dur);
    from = to;
    start += dur;
  }
  return 1;
}

/** A plain sine squiggle, used for single voices. */
export function sinePath(x0: number, y: number, len: number, amp: number, phase = 0, waves = 2): string {
  const pts: string[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + t * len;
    const yy = y + Math.sin(t * Math.PI * 2 * waves + phase) * amp;
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(2)} ${yy.toFixed(2)}`);
  }
  return pts.join(" ");
}

/** Clamped interpolate, for SVG geometry. */
export function at(frame: number, input: number[], output: number[], easing: (t: number) => number = easeInOut): number {
  return interpolate(frame, input, output, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing });
}

/**
 * A full-frame SVG whose children draw in logo units: the 64-unit logo is
 * centred at (cx, cy) and `size` pixels wide.
 */
export const Stage: React.FC<{ cx: number; cy: number; size: number; rotate?: number; children: React.ReactNode }> = ({ cx, cy, size, rotate = 0, children }) => {
  const s = size / 64;
  return (
    <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: "absolute", inset: 0 }}>
      <g transform={`translate(${cx - 32 * s} ${cy - 32 * s}) scale(${s}) rotate(${rotate} 32 32)`}>{children}</g>
    </svg>
  );
};

export const Round: React.FC<{ opacity?: number; draw?: number }> = ({ opacity = 1, draw = 1 }) => {
  const c = 2 * Math.PI * 31;
  return (
    <>
      <circle cx={32} cy={32} r={31} fill={C.round} opacity={opacity} />
      <circle
        cx={32}
        cy={32}
        r={31}
        fill="none"
        stroke={C.line}
        strokeWidth={0.5}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - draw)}
        transform="rotate(-90 32 32)"
      />
    </>
  );
};

export const Stems: React.FC<{ left?: number; right?: number; rightGrow?: number }> = ({ left = 1, right = 1, rightGrow = 1 }) => {
  const h = STEM_R.h * rightGrow;
  return (
    <>
      <rect x={STEM_L.x} y={STEM_L.y} width={STEM_L.w} height={STEM_L.h} rx={4} fill={C.white} opacity={left} />
      <rect x={STEM_R.x} y={32 - h / 2} width={STEM_R.w} height={Math.max(h, STEM_R.w)} rx={4} fill={C.white} opacity={right} />
    </>
  );
};

export const Wave: React.FC<{ f: number; draw?: number; opacity?: number }> = ({ f, draw = 1, opacity = 1 }) => (
  <path
    d={wavePath(f)}
    fill="none"
    stroke={C.amber}
    strokeWidth={4}
    strokeLinecap="round"
    strokeLinejoin="round"
    pathLength={1}
    strokeDasharray={1}
    strokeDashoffset={1 - draw}
    opacity={draw > 0.001 ? opacity : 0}
  />
);

/** The whole mark, with the talking wave. */
export const Logo: React.FC<{ frame: number; seed?: string }> = ({ frame, seed }) => (
  <>
    <Round />
    <Stems />
    <Wave f={voiceFactor(frame, seed)} />
  </>
);
