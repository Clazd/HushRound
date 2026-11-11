"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The HushRound mark: a round (the class) with an H inside it (two people,
 * both unseen), joined by an amber wave that is strongest at the speaker and
 * smaller towards the listener: a voice, hushed as it crosses.
 *
 * With `animated`, the wave talks: every swing goes the other way with a new
 * random height, now and then dropping quiet like a pause between words. It
 * stays still for people who ask for reduced motion.
 */

/** The wave with its heights scaled by `f` (1 = the resting logo; negative flips it). */
function wave(f: number) {
  const y = (a: number) => +(32 + a * f).toFixed(2);
  return `M18.5 32 C20.5 ${y(-7.5)} 24 ${y(-7.5)} 26 32 C28 ${y(6)} 31 ${y(6)} 33 32 C34.5 ${y(-3.5)} 36.5 ${y(-3.5)} 38 32 C39.5 ${y(2)} 42 ${y(2)} 45.5 32`;
}

const REST = wave(1);

/**
 * The next swing of a "voice": always the opposite direction, with a random
 * height, and now and then a quiet moment (like a pause between words).
 * Decorative only, so Math.random is fine here.
 */
function nextSwing(from: number): number {
  const dir = from > 0 ? -1 : 1;
  const quiet = Math.random() < 0.15;
  return dir * (quiet ? 0.1 + Math.random() * 0.15 : 0.35 + Math.random() * 0.65);
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Drives the path's shape frame by frame: each swing lasts 0.23–0.35 s. */
function useVoice(path: React.RefObject<SVGPathElement | null>, on: boolean) {
  useEffect(() => {
    const el = path.current;
    if (!on || !el) return;
    let from = 1;
    let to = nextSwing(from);
    let start = performance.now();
    let dur = 230 + Math.random() * 120;
    let raf = requestAnimationFrame(function frame(now) {
      let t = (now - start) / dur;
      if (t >= 1) {
        from = to;
        to = nextSwing(from);
        start = now;
        dur = 230 + Math.random() * 120;
        t = 0;
      }
      el.setAttribute("d", wave(from + (to - from) * easeInOut(t)));
      raf = requestAnimationFrame(frame);
    });
    return () => {
      cancelAnimationFrame(raf);
      el.setAttribute("d", REST);
    };
  }, [path, on]);
}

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
  const path = useRef<SVGPathElement>(null);
  useVoice(path, animated && motion);
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden focusable="false">
      {/* On navy pages the round lifts a step so it stays visible (--logo-round). */}
      <circle cx="32" cy="32" r="31" style={{ fill: "var(--logo-round, #0B1430)" }} />
      <rect x="19" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <rect x="37" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <path ref={path} d={REST} fill="none" stroke="#F5B544" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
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
