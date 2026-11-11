import React from "react";
import { AbsoluteFill, Easing, interpolate, random } from "remotion";
import { LogoMark } from "./mark";
import { C, FONT } from "./theme";

/* ------------------------------------------------------------------ the hall */

/**
 * Inside the round: a lecture hall seen from a seat. Rows of heads in
 * perspective; at the front, the professor (a white stem) and the screen.
 */
export const F = 900; // focal length
export const EYE_Y = 470; // eye level on screen

type Head = { X: number; Y: number; Z: number; i: number };
export const HEADS: Head[] = (() => {
  const out: Head[] = [];
  let i = 0;
  for (let k = 6; k >= 0; k--) {
    const n = 6 + k;
    const Z = 2.8 + k * 1.95;
    const Y = -0.8 - 0.06 * k; // far rows rise towards the horizon, near rows fill the bottom
    for (let j = 0; j < n; j++) {
      // Half a seat across from the row in front, plus a little disorder: people never sit in a grid.
      out.push({
        X: (j - (n - 1) / 2) * 1.5 + (k % 2) * 0.75 + (random(`hx${k}-${j}`) - 0.5) * 0.55,
        Y: Y + (random(`hy${k}-${j}`) - 0.5) * 0.12,
        Z: Z + (random(`hz${k}-${j}`) - 0.5) * 0.5,
        i: i++,
      });
    }
  }
  return out; // far rows first, so nearer heads paint over them
})();

export const project = (X: number, Y: number, Z: number, camZ = 0) => {
  const d = Z - camZ;
  return { x: 960 + (X / d) * F, y: EYE_Y - (Y / d) * F, s: F / d, d };
};

/** Where head `i` sits on screen. */
export const headAt = (i: number, camZ = 0) => {
  const h = HEADS[i];
  const p = project(h.X, h.Y, h.Z, camZ);
  return { x: p.x, y: p.y, r: 0.25 * p.s };
};

export const lerpColor = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((o) => parseInt(a.slice(o, o + 2), 16));
  const pb = [1, 3, 5].map((o) => parseInt(b.slice(o, o + 2), 16));
  return `rgb(${pa.map((v, k) => Math.round(v + (pb[k] - v) * Math.min(1, Math.max(0, t)))).join(",")})`;
};

export const Hall: React.FC<{ camZ: number; turn?: (i: number) => number; eyes?: number; front?: boolean; bob?: number }> = ({
  camZ,
  turn = () => 0,
  eyes = 1,
  front = true,
  bob = 0,
}) => {
  const board = project(0, 0.5, 19, camZ);
  const prof = project(0, -0.35, 17.5, camZ);
  return (
    <>
      <defs>
        <radialGradient id="hallGlow" cx="50%" cy="38%" r="70%">
          <stop offset="0" stopColor="#2A3A6A" />
          <stop offset="1" stopColor={C.round} />
        </radialGradient>
      </defs>
      <rect x={-2000} y={-1500} width={5920} height={4080} fill="url(#hallGlow)" />
      {front && board.d > 0.3 && (
        <>
          <rect x={board.x - 3.4 * board.s} y={board.y - 1.1 * board.s} width={6.8 * board.s} height={2.4 * board.s} rx={0.12 * board.s} fill={C.white} opacity={0.07} />
          <rect x={prof.x - 0.28 * prof.s} y={prof.y - 0.85 * prof.s} width={0.56 * prof.s} height={1.7 * prof.s} rx={0.28 * prof.s} fill={C.white} opacity={0.9} />
        </>
      )}
      {HEADS.map((h) => {
        const p = project(h.X, h.Y, h.Z, camZ);
        if (p.d < 0.35) return null;
        const R = 0.25 * p.s;
        const t = turn(h.i);
        const fog = interpolate(p.d, [6, 16], [1, 0.35], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const dy = Math.sin(bob + h.i * 1.3) * R * 0.04; // people breathe
        return (
          <g key={h.i} opacity={fog} transform={`translate(0 ${dy})`}>
            <ellipse cx={p.x} cy={p.y + R * 1.35} rx={R * 1.55} ry={R * 0.85} fill={C.surface} />
            <circle cx={p.x} cy={p.y} r={R} fill={lerpColor("#7F8AAD", C.star, t)} />
            <g transform={`translate(${p.x + (1 - t) * R * 0.95} ${p.y - R * 0.05})`} opacity={Math.min(1, t * 1.4)}>
              <circle cx={-R * 0.34} cy={0} r={R * 0.13 * eyes} fill={C.navy} />
              <circle cx={R * 0.34} cy={0} r={R * 0.13 * eyes} fill={C.navy} />
            </g>
          </g>
        );
      })}
    </>
  );
};

/* ------------------------------------------------------------------ the app, as students see it */

/** A phone. `children` is the screen, drawn at 360 × 740 and scaled to `width`. */
export const Phone: React.FC<{
  x: number;
  y: number;
  width: number;
  rotY?: number;
  rotZ?: number;
  opacity?: number;
  glow?: number;
  children: React.ReactNode;
}> = ({ x, y, width, rotY = 0, rotZ = 0, opacity = 1, glow = 0, children }) => {
  const k = width / 360;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 360,
        height: 740,
        transformOrigin: "0 0",
        transform: `scale(${k}) perspective(1400px) rotateY(${rotY}deg) rotate(${rotZ}deg)`,
        opacity,
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          borderRadius: 52,
          background: "#05091A",
          padding: 12,
          boxSizing: "border-box",
          boxShadow: `0 40px 90px rgba(0,0,0,0.55), 0 0 0 2px #2C3A63${glow > 0 ? `, 0 0 ${60 * glow}px rgba(245,181,68,${0.6 * glow})` : ""}`,
        }}
      >
        <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 42, background: C.navy, overflow: "hidden", fontFamily: FONT, color: C.text }}>
          {children}
        </div>
      </div>
    </div>
  );
};

/** The student screen from the app: a prompt, the text being typed, and Check privacy. */
export const WriteScreen: React.FC<{ prompt: string; typed: string; caret: boolean }> = ({ prompt, typed, caret }) => (
  <div style={{ padding: "34px 26px", display: "flex", flexDirection: "column", gap: 18 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 20, fontWeight: 700 }}>
      <LogoMark size={30} /> HushRound
    </div>
    <div style={{ fontSize: 15, color: C.muted }}>You&apos;re in · ~24 joined</div>
    <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2, marginTop: 10 }}>{prompt}</div>
    <div
      style={{
        minHeight: 190,
        borderRadius: 12,
        border: `1.5px solid ${C.line}`,
        background: "#1F2C52",
        padding: 16,
        fontSize: 22,
        lineHeight: 1.35,
      }}
    >
      {typed}
      <span style={{ opacity: caret ? 1 : 0, color: C.amber }}>|</span>
    </div>
    <div style={{ marginTop: 8, height: 60, borderRadius: 10, background: C.amber, color: C.navy, display: "grid", placeItems: "center", fontSize: 22, fontWeight: 800 }}>
      Check privacy
    </div>
  </div>
);

export const TAG_COLOR: Record<string, string> = {
  Praise: "#17784F",
  Concern: "#C23B3B",
  Question: "#086E9C",
  Confusion: "#4A56D6",
  Suggestion: "#7A4DD8",
};

/** A comment as the projector shows it (Day theme), optionally still wearing a name tag. */
export const CommentCard: React.FC<{ text: string; tag: string; name?: string; nameFly?: number; width?: number; dark?: boolean }> = ({
  text,
  tag,
  name,
  nameFly = 0,
  width = 380,
  dark = false,
}) => (
  <div
    style={{
      position: "relative",
      width,
      padding: "18px 20px",
      borderRadius: 14,
      background: dark ? "#16213F" : "#FFFFFF",
      color: dark ? C.text : C.navy,
      fontFamily: FONT,
      boxShadow: "0 16px 40px rgba(0,0,0,0.35)",
      boxSizing: "border-box",
    }}
  >
    {name && (
      <div
        style={{
          position: "absolute",
          top: -18,
          left: 16,
          padding: "4px 12px",
          borderRadius: 999,
          background: C.amber,
          color: C.navy,
          fontSize: 20,
          fontWeight: 800,
          // The name tag burns off: it lifts, tilts, blurs and fades.
          opacity: 1 - nameFly,
          transform: `translate(${-nameFly * 30}px, ${-nameFly * 70}px) rotate(${-nameFly * 35}deg) scale(${1 + nameFly * 0.3})`,
          filter: `blur(${nameFly * 6}px)`,
          boxShadow: nameFly > 0 ? `0 0 ${30 * nameFly}px rgba(245,181,68,0.9)` : undefined,
        }}
      >
        {name}
      </div>
    )}
    <div style={{ fontSize: 26, lineHeight: 1.3, fontWeight: 500 }}>{text}</div>
    <div
      style={{
        marginTop: 10,
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        padding: "4px 12px",
        borderRadius: 999,
        border: `1.5px solid ${dark ? C.line : "#D5DBEA"}`,
        color: dark ? C.muted : TAG_COLOR[tag],
        fontSize: 18,
        fontWeight: 700,
      }}
    >
      <span style={{ width: 9, height: 9, borderRadius: 9, background: TAG_COLOR[tag] }} />
      {tag}
    </div>
  </div>
);

/** The face-down side of a comment: the mark, nothing else. */
export const CardBack: React.FC<{ width?: number }> = ({ width = 380 }) => (
  <div
    style={{
      width,
      height: width * 0.42,
      borderRadius: 14,
      background: "#33467D",
      border: `3px solid ${C.amber}`,
      display: "grid",
      placeItems: "center",
      boxShadow: "0 16px 40px rgba(0,0,0,0.35)",
    }}
  >
    <LogoMark size={width * 0.2} />
  </div>
);

/* ------------------------------------------------------------------ titles */

/** The mode's name, top left: a small "when" over a big title, wiped in and out. */
export const TitleChip: React.FC<{ frame: number; when: string; title: string; end: number }> = ({ frame, when, title, end }) => {
  const inP = interpolate(frame, [14, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const outP = interpolate(frame, [end - 22, end - 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic) });
  return (
    <AbsoluteFill style={{ padding: "70px 96px", fontFamily: FONT, pointerEvents: "none" }}>
      <div style={{ clipPath: `inset(0 ${100 - inP * 100}% 0 0)`, opacity: 1 - outP, translate: `${-outP * 40}px 0px` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 36, color: C.amber, fontWeight: 700 }}>
          <span style={{ width: 14, height: 14, borderRadius: 14, background: C.amber }} />
          {when}
        </div>
        <div style={{ fontSize: 96, fontWeight: 800, color: C.text, letterSpacing: "-0.02em", lineHeight: 1.05, textShadow: "0 4px 30px rgba(5,10,26,0.8)" }}>{title}</div>
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ small shapes */

export const starPath = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
};

/** Typed text up to frame `f`, starting at `start`, `cps` characters per second. */
export const typed = (text: string, f: number, start: number, cps = 22) => text.slice(0, Math.max(0, Math.floor(((f - start) / 30) * cps)));
