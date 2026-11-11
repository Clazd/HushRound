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

/* ------------------------------------------------------------------ people */

type Style = "short" | "long" | "curly" | "bun" | "buzz" | "ponytail";
export type Look = { skin: string; hair: string; shirt: string; style: Style };

const SKINS = ["#F1C6A8", "#E0AC8A", "#C68E6A", "#9C6B4E", "#F5D3B8", "#B97E5B"];
const HAIRS = ["#2B1D16", "#1E1E24", "#4A3222", "#6B4A2E", "#B07A3E", "#D9B26A", "#8A3B22"];
const SHIRTS = ["#3B4F8A", "#5A3E7A", "#2F6B5E", "#7A4B3A", "#34557A", "#6B6F8A", "#8A3B4F", "#3E6B8A"];
const STYLES: Style[] = ["short", "short", "long", "curly", "bun", "buzz", "ponytail", "long"];

/** A student's look, the same every render. */
export const lookOf = (seed: string): Look => {
  const pick = <T,>(arr: T[], k: string) => arr[Math.floor(random(`${seed}-${k}`) * arr.length)];
  return { skin: pick(SKINS, "skin"), hair: pick(HAIRS, "hair"), shirt: pick(SHIRTS, "shirt"), style: pick(STYLES, "style") };
};

/**
 * A person, head centre (x, y), head radius r. `turn` 0 = seen from behind,
 * 1 = facing you; `side` 1 = in profile facing right. `body` adds a standing torso.
 */
export const Person: React.FC<{ x: number; y: number; r: number; look: Look; turn?: number; side?: number; eyes?: number; body?: number; opacity?: number }> = ({
  x,
  y,
  r,
  look,
  turn = 0,
  side = 0,
  eyes = 1,
  body = 0,
  opacity = 1,
}) => {
  const t = Math.min(1, Math.max(0, turn));
  const fx = side * r * 0.42; // where the face points
  const slide = (1 - t) * r * 0.9;
  const hairOpacity = look.style === "buzz" ? 0.75 : 1;
  const curls = [-0.7, -0.25, 0.25, 0.7];
  return (
    <g opacity={opacity}>
      {/* Behind the head: long hair, a ponytail. */}
      {side === 0 && look.style === "long" && <rect x={x - r * 0.98} y={y - r * 0.2} width={r * 1.96} height={r * 1.55} rx={r * 0.6} fill={look.hair} />}
      {side === 0 && look.style === "ponytail" && <ellipse cx={x} cy={y + r * 0.55} rx={r * 0.32} ry={r * 0.75} fill={look.hair} />}
      {/* Body: a standing torso, or shoulders above a seat. */}
      {body > 0 ? (
        <rect x={x - r * 1.25} y={y + r * 0.85} width={r * 2.5} height={r * body} rx={r * 0.9} fill={look.shirt} />
      ) : (
        <ellipse cx={x} cy={y + r * 1.4} rx={r * 1.55} ry={r * 0.88} fill={look.shirt} />
      )}
      <circle cx={x} cy={y} r={r} fill={look.skin} />
      {side === 0 && look.style === "bun" && <circle cx={x} cy={y - r * 1.0} r={r * 0.38} fill={look.hair} />}
      {/* Seen from behind: the back of the head. */}
      <g opacity={1 - t}>
        <circle cx={x} cy={y - r * 0.03} r={r * 1.03} fill={look.hair} opacity={hairOpacity} />
        {look.style === "curly" && curls.map((k) => <circle key={k} cx={x + k * r} cy={y - r * 0.85} r={r * 0.35} fill={look.hair} />)}
      </g>
      {/* In profile (three-quarter, facing right): hair on the top and back, both eyes, the mouth. */}
      {side > 0 && t > 0 && (
        <g opacity={Math.min(1, t * 1.3)}>
          {look.style === "long" && <rect x={x - r * 1.08} y={y - r * 0.3} width={r * 0.9} height={r * 1.55} rx={r * 0.45} fill={look.hair} />}
          <path
            d={`M${x - r * 1.0} ${y + r * (look.style === "buzz" ? 0.1 : 0.4)} A ${r * 1.02} ${r * 1.02} 0 0 1 ${x + r * 0.62} ${y - r * 0.8} Q ${x - r * 0.05} ${y - r * 0.42} ${x - r * 0.5} ${y + r * 0.42} Z`}
            fill={look.hair}
            opacity={hairOpacity}
          />
          {look.style === "curly" && [-0.75, -0.35, 0.05, 0.4].map((k, j) => <circle key={k} cx={x + k * r} cy={y - r * (0.82 - j * 0.04) + (k < -0.5 ? r * 0.3 : 0)} r={r * 0.33} fill={look.hair} />)}
          {look.style === "bun" && <circle cx={x - r * 0.72} cy={y - r * 0.62} r={r * 0.36} fill={look.hair} />}
          {look.style === "ponytail" && <ellipse cx={x - r * 1.05} cy={y + r * 0.2} rx={r * 0.28} ry={r * 0.65} fill={look.hair} transform={`rotate(20 ${x - r * 1.05} ${y + r * 0.2})`} />}
          <circle cx={x + r * 0.16} cy={y - r * 0.02} r={r * 0.095 * eyes} fill={C.navy} />
          <circle cx={x + r * 0.55} cy={y - r * 0.02} r={r * 0.11 * eyes} fill={C.navy} />
          <path d={`M${x + r * 0.2} ${y + r * 0.36} Q ${x + r * 0.38} ${y + r * 0.5} ${x + r * 0.56} ${y + r * 0.34}`} fill="none" stroke={C.navy} strokeWidth={r * 0.07} strokeLinecap="round" />
        </g>
      )}
      {/* Facing you: the face slides round. */}
      <g opacity={side > 0 ? 0 : Math.min(1, t * 1.3)} transform={`translate(${slide} 0)`}>
        <path
          d={`M${x - r * 1.0 - fx * 0.5} ${y - r * 0.05} A ${r} ${r} 0 0 1 ${x + r * 1.0 - fx * 0.5} ${y - r * 0.05} Q ${x + fx * 0.2} ${look.style === "buzz" ? y - r * 0.75 : y - r * 0.55} ${x - r * 1.0 - fx * 0.5} ${y - r * 0.05} Z`}
          fill={look.hair}
          opacity={hairOpacity}
        />
        {look.style === "long" && (
          <>
            <rect x={x - r * 1.02 - fx * 0.5} y={y - r * 0.2} width={r * 0.3} height={r * 1.2} rx={r * 0.15} fill={look.hair} />
            <rect x={x + r * 0.72 - fx * 0.5} y={y - r * 0.2} width={r * 0.3} height={r * 1.2} rx={r * 0.15} fill={look.hair} />
          </>
        )}
        {look.style === "curly" && curls.map((k) => <circle key={k} cx={x + k * r - fx * 0.4} cy={y - r * 0.82} r={r * 0.33} fill={look.hair} />)}
        {side > 0 ? (
          <circle cx={x + r * 0.5} cy={y - r * 0.02} r={r * 0.11 * eyes} fill={C.navy} />
        ) : (
          <>
            <circle cx={x - r * 0.32 + fx} cy={y - r * 0.02} r={r * 0.11 * eyes} fill={C.navy} />
            <circle cx={x + r * 0.32 + fx} cy={y - r * 0.02} r={r * 0.11 * eyes} fill={C.navy} />
          </>
        )}
        <path d={`M${x - r * 0.17 + fx * 1.1} ${y + r * 0.36} Q ${x + fx * 1.1} ${y + r * 0.5} ${x + r * 0.17 + fx * 1.1} ${y + r * 0.36}`} fill="none" stroke={C.navy} strokeWidth={r * 0.07} strokeLinecap="round" />
      </g>
    </g>
  );
};

/** The professor: glasses, a mustache, grey at the sides, an amber tie. `side` -1 = turned to the left. */
export const Professor: React.FC<{ x: number; y: number; r: number; side?: number; opacity?: number }> = ({ x, y, r, side = 0, opacity = 1 }) => {
  const fx = side * r * 0.28;
  return (
    <g opacity={opacity}>
      {/* Jacket, shirt, tie. */}
      <rect x={x - r * 1.35} y={y + r * 0.9} width={r * 2.7} height={r * 3.9} rx={r * 0.95} fill="#24345E" />
      <path d={`M${x - r * 0.55} ${y + r * 0.95} L${x} ${y + r * 1.9} L${x + r * 0.55} ${y + r * 0.95} Z`} fill="#F4F4F0" />
      <path d={`M${x - r * 0.13} ${y + r * 1.05} L${x + r * 0.13} ${y + r * 1.05} L${x + r * 0.2} ${y + r * 2.2} L${x} ${y + r * 2.45} L${x - r * 0.2} ${y + r * 2.2} Z`} fill={C.amber} />
      {/* Head. */}
      <circle cx={x} cy={y} r={r} fill="#E8B896" />
      <ellipse cx={x - r * 0.92} cy={y - r * 0.05} rx={r * 0.28} ry={r * 0.5} fill="#B8BCC8" />
      <ellipse cx={x + r * 0.92} cy={y - r * 0.05} rx={r * 0.28} ry={r * 0.5} fill="#B8BCC8" />
      <ellipse cx={x - r * 0.25 + fx} cy={y - r * 0.62} rx={r * 0.22} ry={r * 0.1} fill="#FFFFFF" opacity={0.35} />
      {/* Eyebrows, glasses, mustache, smile. */}
      <path d={`M${x - r * 0.55 + fx} ${y - r * 0.38} q ${r * 0.2} ${-r * 0.1} ${r * 0.38} 0 M${x + r * 0.17 + fx} ${y - r * 0.38} q ${r * 0.2} ${-r * 0.1} ${r * 0.38} 0`} fill="none" stroke="#8A8F9C" strokeWidth={r * 0.09} strokeLinecap="round" />
      <circle cx={x - r * 0.36 + fx} cy={y - r * 0.05} r={r * 0.27} fill="#FFFFFF" fillOpacity={0.25} stroke="#1B2340" strokeWidth={r * 0.08} />
      <circle cx={x + r * 0.36 + fx} cy={y - r * 0.05} r={r * 0.27} fill="#FFFFFF" fillOpacity={0.25} stroke="#1B2340" strokeWidth={r * 0.08} />
      <line x1={x - r * 0.09 + fx} y1={y - r * 0.08} x2={x + r * 0.09 + fx} y2={y - r * 0.08} stroke="#1B2340" strokeWidth={r * 0.07} />
      <circle cx={x - r * 0.36 + fx} cy={y - r * 0.05} r={r * 0.08} fill={C.navy} />
      <circle cx={x + r * 0.36 + fx} cy={y - r * 0.05} r={r * 0.08} fill={C.navy} />
      <path
        d={`M${x - r * 0.48 + fx} ${y + r * 0.42} Q ${x - r * 0.25 + fx} ${y + r * 0.18} ${x + fx} ${y + r * 0.3} Q ${x + r * 0.25 + fx} ${y + r * 0.18} ${x + r * 0.48 + fx} ${y + r * 0.42} Q ${x + r * 0.2 + fx} ${y + r * 0.5} ${x + fx} ${y + r * 0.42} Q ${x - r * 0.2 + fx} ${y + r * 0.5} ${x - r * 0.48 + fx} ${y + r * 0.42} Z`}
        fill="#5E626E"
      />
      <path d={`M${x - r * 0.18 + fx} ${y + r * 0.6} Q ${x + fx} ${y + r * 0.7} ${x + r * 0.18 + fx} ${y + r * 0.6}`} fill="none" stroke="#7A3A3A" strokeWidth={r * 0.07} strokeLinecap="round" />
    </g>
  );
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
          <Professor x={prof.x} y={prof.y - 0.55 * prof.s} r={0.22 * prof.s} />
        </>
      )}
      {HEADS.map((h) => {
        const p = project(h.X, h.Y, h.Z, camZ);
        if (p.d < 0.35) return null;
        const R = 0.25 * p.s;
        const fog = interpolate(p.d, [6, 16], [1, 0.35], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const dy = Math.sin(bob + h.i * 1.3) * R * 0.04; // people breathe
        return (
          <g key={h.i} opacity={fog} transform={`translate(0 ${dy})`}>
            <Person x={p.x} y={p.y} r={R} look={lookOf(`s${h.i}`)} turn={turn(h.i)} eyes={eyes} />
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
