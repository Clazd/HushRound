import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import { ASKER, Backdrop, Caption, SEATS, Warp, shake } from "../common";
import { Round, Stage, at, sinePath } from "../logo";
import { C, SCENES } from "../theme";

/**
 * Inside the round: a lecture hall seen from your own seat. Rows of heads in
 * perspective, the professor (a white stem) at the front.
 */
const F = 900; // focal length
const CY = 470; // eye level on screen

type Head = { X: number; Y: number; Z: number; i: number };
const HEADS: Head[] = (() => {
  const out: Head[] = [];
  let i = 0;
  for (let k = 6; k >= 0; k--) {
    const n = 6 + k;
    const Z = 2.8 + k * 1.95;
    const Y = -0.8 - 0.06 * k; // a gentle slope: far rows rise towards the horizon, near rows fill the bottom
    for (let j = 0; j < n; j++) {
      // Each row sits half a seat across from the one in front: heads show between heads.
      // A little disorder: people never sit in a perfect grid.
      out.push({ X: (j - (n - 1) / 2) * 1.5 + (k % 2) * 0.75 + (random(`hx${k}-${j}`) - 0.5) * 0.55, Y: Y + (random(`hy${k}-${j}`) - 0.5) * 0.12, Z: Z + (random(`hz${k}-${j}`) - 0.5) * 0.5, i: i++ });
    }
  }
  return out; // far rows first, so nearer heads paint over them
})();

const lerpColor = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((o) => parseInt(a.slice(o, o + 2), 16));
  const pb = [1, 3, 5].map((o) => parseInt(b.slice(o, o + 2), 16));
  return `rgb(${pa.map((v, k) => Math.round(v + (pb[k] - v) * Math.min(1, Math.max(0, t)))).join(",")})`;
};

const Hall: React.FC<{ camZ: number; turn: (i: number) => number; eyes?: number }> = ({ camZ, turn, eyes = 1 }) => {
  const project = (X: number, Y: number, Z: number) => {
    const d = Z - camZ;
    return { x: 960 + (X / d) * F, y: CY - (Y / d) * F, s: F / d, d };
  };
  const board = project(0, 0.5, 19);
  const prof = project(0, -0.35, 17.5);
  return (
    <>
      <defs>
        <radialGradient id="hallGlow" cx="50%" cy="38%" r="70%">
          <stop offset="0" stopColor="#2A3A6A" />
          <stop offset="1" stopColor={C.round} />
        </radialGradient>
      </defs>
      <rect x={-2000} y={-1500} width={5920} height={4080} fill="url(#hallGlow)" />
      {board.d > 0.3 && (
        <>
          {/* The screen at the front, and the professor: a white stem. */}
          <rect x={board.x - 3.4 * board.s} y={board.y - 1.1 * board.s} width={6.8 * board.s} height={2.4 * board.s} rx={0.12 * board.s} fill={C.white} opacity={0.07} />
          <rect x={prof.x - 0.28 * prof.s} y={prof.y - 0.85 * prof.s} width={0.56 * prof.s} height={1.7 * prof.s} rx={0.28 * prof.s} fill={C.white} opacity={0.9} />
        </>
      )}
      {HEADS.map((h) => {
        const p = project(h.X, h.Y, h.Z);
        if (p.d < 0.35) return null;
        const R = 0.25 * p.s;
        const t = turn(h.i);
        const fog = interpolate(p.d, [6, 16], [1, 0.35], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        return (
          <g key={h.i} opacity={fog}>
            <ellipse cx={p.x} cy={p.y + R * 1.35} rx={R * 1.55} ry={R * 0.85} fill={C.surface} />
            <circle cx={p.x} cy={p.y} r={R} fill={lerpColor("#7F8AAD", C.star, t)} />
            {/* Turning round: the eyes slide in from the side. */}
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

/** 1. Fly through space into the round, and into a lecture hall. Your question rises, then sinks. */
export const Silence: React.FC = () => {
  const f = useCurrentFrame();
  const enter = at(f, [4, 50], [0, 1], Easing.in(Easing.cubic));
  const win = 16 * Math.pow(95, enter); // the round, rushing towards us
  const camZ = at(f, [0, 86], [-18, 0], Easing.out(Easing.cubic));
  const thought = at(f, [100, 116, 140, 158], [0, 1, 1, 0]);
  const rise = at(f, [100, 128], [1110, 800], Easing.out(Easing.cubic)) + at(f, [138, 158], [0, 160], Easing.in(Easing.cubic));
  const amp = at(f, [100, 122, 134, 152], [0, 26, 26, 2]);
  return (
    <AbsoluteFill>
      <Warp travel={at(f, [0, 56], [0, 1.8], Easing.out(Easing.quad))} streak={at(f, [0, 30, 56], [0.02, 0.22, 0.01])} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <clipPath id="window">
            <circle cx={960} cy={540} r={win} />
          </clipPath>
          <radialGradient id="you" cx="50%" cy="100%" r="60%">
            <stop offset="0" stopColor={C.amber} stopOpacity={0.55} />
            <stop offset="1" stopColor={C.amber} stopOpacity={0} />
          </radialGradient>
        </defs>
        <g clipPath="url(#window)">
          <Hall camZ={camZ} turn={() => 0} />
        </g>
        <circle cx={960} cy={540} r={win} fill="none" stroke={C.amber} strokeWidth={3} opacity={at(f, [4, 20, 40, 50], [0, 0.9, 0.6, 0])} />
        {/* You: a warm glow at the bottom of the frame, and the question that almost gets out. */}
        <rect x={0} y={560} width={1920} height={520} fill="url(#you)" opacity={thought} />
        <path d={sinePath(880, rise, 160, amp, f / 2.2, 2)} fill="none" stroke={C.amber} strokeWidth={9} strokeLinecap="round" opacity={thought} />
      </svg>
      <Caption from={100} to={SCENES.silence}>The one question nobody asks</Caption>
    </AbsoluteFill>
  );
};

/** 2. Everyone turns round to look at you. At once. Then you shrink back into the round. */
export const Seen: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.seen;
  const turnAt = (i: number) => 58 + random(`turn${i}`) * 9; // "30 heads turn around"
  const eyes = 1 + at(f, [100, 106], [0, 0.6], Easing.out(Easing.back(2.5))); // "At once"
  const punch = at(f, [100, 107, 126], [1, 1.07, 1.03]);
  const iris = at(f, [110, end], [1, 0], Easing.inOut(Easing.cubic));
  const r = 310 + iris * 1300;
  const icy = 470 + iris * 70;
  const topView = at(f, [116, end - 2], [0, 1]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill style={{ translate: f < 100 ? shake(f, 62, 10) : shake(f, 101, 24, 16) }}>
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <clipPath id="iris">
              <circle cx={960} cy={icy} r={r} />
            </clipPath>
            <radialGradient id="spot" cx="50%" cy="100%" r="75%">
              <stop offset="0" stopColor="#FFF4D6" stopOpacity={0.5} />
              <stop offset="1" stopColor="#FFF4D6" stopOpacity={0} />
            </radialGradient>
          </defs>
          <g clipPath="url(#iris)">
            <g transform={`translate(960 540) scale(${punch * (0.45 + 0.55 * iris)}) translate(-960 -540)`} opacity={1 - topView}>
              <Hall camZ={at(f, [0, 110], [0, 0.5])} turn={(i) => at(f, [turnAt(i), turnAt(i) + 7], [0, 1], Easing.out(Easing.cubic))} eyes={eyes} />
              {/* The light finds you. */}
              <rect x={-2000} y={-1500} width={5920} height={4080} fill="url(#spot)" opacity={at(f, [4, 30], [0, 1])} />
            </g>
          </g>
          <circle cx={960} cy={icy} r={r} fill="none" stroke={C.line} strokeWidth={2} opacity={at(f, [110, 120], [0, 1])} />
        </svg>
        {/* Seen from above again: the round and its seats, ready to gather. */}
        <AbsoluteFill style={{ opacity: topView }}>
          <Stage cx={960} cy={470} size={640}>
            <Round />
            {SEATS.map((s, i) => (
              <circle key={i} cx={s.x} cy={s.y} r={1.2} fill={i === ASKER ? C.amber : C.muted} opacity={0.85} />
            ))}
          </Stage>
        </AbsoluteFill>
      </AbsoluteFill>
      <Caption from={42} to={end}>30 heads turn around. At once</Caption>
    </AbsoluteFill>
  );
};

