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
          opacity: fade(frame, from, to),
          translate: `0px ${interpolate(frame, [from, from + 18], [16, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) })}px`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** Right-hand text for the three mode scenes. */
export const ModePanel: React.FC<{ when: string; title: string; text: string; end: number }> = ({ when, title, text, end }) => {
  const frame = useCurrentFrame();
  const rise = (d: number) => ({
    opacity: fade(frame, 6 + d, end),
    translate: `0px ${interpolate(frame, [6 + d, 30 + d], [24, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) })}px`,
  });
  return (
    <AbsoluteFill style={{ left: 1010, right: 120, justifyContent: "center", fontFamily: FONT }}>
      <div style={{ fontSize: 44, fontWeight: 400, color: C.muted, ...rise(0) }}>{when}</div>
      <div style={{ fontSize: 112, fontWeight: 800, color: C.text, lineHeight: 1.05, letterSpacing: "-0.02em", marginTop: 8, ...rise(6) }}>{title}</div>
      <div style={{ fontSize: 52, fontWeight: 400, color: C.muted, lineHeight: 1.3, marginTop: 28, maxWidth: 760, ...rise(14) }}>{text}</div>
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
