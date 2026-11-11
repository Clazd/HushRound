import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import { C, FONT } from "./theme";

/** Night sky behind everything: fixed faint stars, so no star stands for anyone. */
export const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: C.navy }}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: 90 }, (_, i) => {
          const x = random(`sx${i}`) * 1920;
          const y = random(`sy${i}`) * 1080;
          const r = 0.8 + random(`sr${i}`) * 1.4;
          const tw = 0.18 + 0.14 * Math.sin(frame / 40 + i * 1.7);
          return <circle key={i} cx={x} cy={y} r={r} fill={C.star} opacity={tw} />;
        })}
      </svg>
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 45%, rgba(5,10,26,0.75) 100%)" }} />
    </AbsoluteFill>
  );
};

const fade = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, from + 14, to - 12, to], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

/** One line of story text at the bottom of the frame. */
export const Caption: React.FC<{ from: number; to: number; children: React.ReactNode }> = ({ from, to, children }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 96 }}>
      <div
        style={{
          fontFamily: FONT,
          fontWeight: 700,
          fontSize: 68,
          color: C.text,
          letterSpacing: "-0.01em",
          textAlign: "center",
          maxWidth: 1600,
          textShadow: "0 2px 22px rgba(5,10,26,0.95), 0 0 6px rgba(5,10,26,0.8)",
          opacity: fade(frame, from, to),
          translate: `0px ${interpolate(frame, [from, from + 18], [16, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) })}px`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** Right-hand text for the three mode scenes: each word of the title swings in on its own. */
export const ModePanel: React.FC<{ when: string; title: string; text: string; end: number }> = ({ when, title, text, end }) => {
  const frame = useCurrentFrame();
  const rise = (d: number) => ({
    opacity: fade(frame, 10 + d, end),
    translate: `0px ${interpolate(frame, [10 + d, 34 + d], [24, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) })}px`,
  });
  return (
    <AbsoluteFill style={{ left: 1010, right: 120, justifyContent: "center", fontFamily: FONT }}>
      <div style={{ fontSize: 44, fontWeight: 400, color: C.amber, ...rise(0) }}>{when}</div>
      <div style={{ fontSize: 112, fontWeight: 800, color: C.text, lineHeight: 1.05, letterSpacing: "-0.02em", marginTop: 8, display: "flex", gap: 28 }}>
        {title.split(" ").map((w, i) => (
          <span
            key={i}
            style={{
              display: "inline-block",
              opacity: fade(frame, 14 + i * 5, end),
              translate: `${interpolate(frame, [14 + i * 5, 34 + i * 5], [120, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.4)) })}px 0px`,
            }}
          >
            {w}
          </span>
        ))}
      </div>
      <div style={{ fontSize: 52, fontWeight: 400, color: C.muted, lineHeight: 1.3, marginTop: 28, maxWidth: 760, ...rise(18) }}>{text}</div>
    </AbsoluteFill>
  );
};

/** Lecture-hall seats inside the round, in logo units: four curved rows. */
export const SEATS: { x: number; y: number }[] = (() => {
  const rows = [
    { y: 22, n: 6 },
    { y: 29, n: 8 },
    { y: 36, n: 8 },
    { y: 43, n: 6 },
  ];
  const out: { x: number; y: number }[] = [];
  for (const row of rows) {
    const span = row.n * 5.4;
    for (let i = 0; i < row.n; i++) {
      const x = 32 - span / 2 + 2.7 + i * 5.4;
      // Rows curve like a lecture hall.
      const y = row.y + ((x - 32) / 16) ** 2 * 2.2;
      out.push({ x, y });
    }
  }
  return out;
})();

/** The student with something to say. */
export const ASKER = 12;

/**
 * Flying through space: stars stream out from the centre. `travel` is how far
 * the camera has moved (grows with time); `streak` is how long each trail is.
 */
export const Warp: React.FC<{ travel: number; streak: number; opacity?: number }> = ({ travel, streak, opacity = 1 }) => {
  const proj = (x: number, y: number, z: number) => {
    const d = 0.04 + z * 0.96;
    return [960 + (x / d) * 220, 540 + (y / d) * 220];
  };
  return (
    <AbsoluteFill style={{ backgroundColor: C.navy, opacity }}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: 160 }, (_, i) => {
          const x = random(`wx${i}`) * 2 - 1;
          const y = (random(`wy${i}`) * 2 - 1) * 0.6;
          const z = (((random(`wz${i}`) - travel) % 1) + 1) % 1;
          const [x1, y1] = proj(x * 4, y * 4, z);
          const [x0, y0] = proj(x * 4, y * 4, Math.min(1, z + streak));
          return (
            <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke={C.star} strokeWidth={1 + (1 - z) * 2.2} strokeLinecap="round" opacity={(1 - z) * 0.8} />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

/**
 * "Through the round": at the start, the scene comes out of the circle (it
 * begins zoomed in and filled with the round's colour); at the end, the
 * camera dives back into it. (cx, cy) is the round's centre on screen.
 */
export const Dive: React.FC<{ cx: number; cy: number; total: number; inFrames?: number; outFrames?: number; children: React.ReactNode }> = ({
  cx,
  cy,
  total,
  inFrames = 0,
  outFrames = 0,
  children,
}) => {
  const frame = useCurrentFrame();
  const MAX = 9;
  const pin = inFrames ? interpolate(frame, [0, inFrames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 0;
  const pout = outFrames ? interpolate(frame, [total - outFrames, total], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) }) : 0;
  const p = Math.max(pin, pout);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transformOrigin: `${cx}px ${cy}px`, scale: String(Math.pow(MAX, p)) }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ backgroundColor: C.round, opacity: interpolate(p, [0.1, 0.45], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }} />
    </AbsoluteFill>
  );
};

/** A short camera jolt, starting at `at`. */
export function shake(frame: number, start: number, strength = 14, length = 12): string {
  const t = frame - start;
  if (t < 0 || t > length) return "0px 0px";
  const k = (1 - t / length) * strength;
  return `${(Math.sin(t * 2.7) * k).toFixed(1)}px ${(Math.cos(t * 3.3) * k * 0.7).toFixed(1)}px`;
}
