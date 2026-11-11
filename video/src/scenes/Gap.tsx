import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import { Backdrop, Caption } from "../common";
import { at } from "../logo";
import { C, FONT } from "../theme";
import { Person, Professor, lookOf } from "../world";

/**
 * 3. Side view of the hall: the class on one side, the professor at the board
 * on the other. On "a gap" the floor splits between them. Then the class
 * folds into one stem, the professor into the other: the H.
 *
 * Timed to the voice: "the class" (38), "the professor" (95), "a gap" (132).
 */
const FLOOR = 760;
const GAP_X = 1060;

// The class, seated in three rows, facing the professor (right).
const CLASS = (() => {
  const rows = [
    { y: 560, r: 34, xs: [170, 260, 350, 440, 530, 620, 710] },
    { y: 625, r: 41, xs: [215, 315, 415, 515, 615, 715] },
    { y: 695, r: 49, xs: [250, 370, 490, 610, 730] },
  ];
  return rows.flatMap((row, k) => row.xs.map((x, j) => ({ x: x + (random(`cx${k}${j}`) - 0.5) * 24, y: row.y + (random(`cy${k}${j}`) - 0.5) * 10, r: row.r, k })));
})();

// The H the scene folds into (same as the logo at 960,470, 640 px wide).
const STEM_L = { x: 830, y: 300, w: 80, h: 340 };
const STEM_R = { x: 1010, y: 300, w: 80, h: 340 };

export const TwoPeople: React.FC = () => {
  const f = useCurrentFrame();

  // Camera: the class, then the professor, then both. Then still while everything folds.
  const fx = interpolate(f, [0, 52, 92, 112, 146], [470, 470, 1480, 1480, 960], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const fy = interpolate(f, [0, 52, 92, 112, 146], [600, 600, 470, 470, 540], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const zoom = interpolate(f, [0, 52, 92, 112, 146], [1.55, 1.45, 1.5, 1.5, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const iris = at(f, [0, 20], [0, 1600], Easing.out(Easing.cubic));
  const m = at(f, [158, 186], [0, 1], Easing.inOut(Easing.cubic)); // folding into the H
  const world = 1 - at(f, [158, 176], [0, 1]);
  const crack = at(f, [128, 134], [0, 1]);
  const open = at(f, [132, 150], [0, 1], Easing.out(Easing.back(1.3)));
  const gw = open * 220 * (1 - m);
  const classGlow = at(f, [36, 44, 70, 84], [0, 1, 1, 0]);
  const profGlow = at(f, [93, 101, 126, 140], [0, 1, 1, 0]);
  const label = (from: number) => ({
    opacity: at(f, [from, from + 10, 150, 160], [0, 1, 1, 0]),
    translate: `0px ${interpolate(f, [from, from + 16], [30, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) })}px`,
  });

  // World point -> screen, through the camera.
  const sx = (x: number) => 960 - fx * zoom + x * zoom;
  const sy = (y: number) => 540 - fy * zoom + y * zoom;

  // The professor's outline (head to feet) shrinks into the right stem.
  const profX = 1452 + (STEM_R.x - 1452) * m;
  const profY = 412 + (STEM_R.y - 412) * m;
  const profH = 336 + (STEM_R.h - 336) * m;
  const profW = 156 + (STEM_R.w - 156) * m;

  return (
    <AbsoluteFill>
      <Backdrop />
      <AbsoluteFill style={{ clipPath: `circle(${iris}px at 960px 540px)` }}>
        <AbsoluteFill style={{ transformOrigin: "0 0", transform: `translate(${960 - fx * zoom}px, ${540 - fy * zoom}px) scale(${zoom})` }}>
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
            <defs>
              <radialGradient id="sideGlow" cx="70%" cy="35%" r="80%">
                <stop offset="0" stopColor="#2E3F72" />
                <stop offset="1" stopColor={C.round} />
              </radialGradient>
              <linearGradient id="chasm" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#050A1A" />
                <stop offset="1" stopColor="#000000" />
              </linearGradient>
              <radialGradient id="spotL">
                <stop offset="0" stopColor="#FFF4D6" stopOpacity={0.35} />
                <stop offset="1" stopColor="#FFF4D6" stopOpacity={0} />
              </radialGradient>
            </defs>
            <g opacity={world}>
              <rect x={-1500} y={-1000} width={4920} height={3080} fill="url(#sideGlow)" />
              {/* Floor, with the gap opening in it. */}
              <rect x={-1500} y={FLOOR} width={4920} height={1500} fill={C.surface} />
              <line x1={-1500} x2={3420} y1={FLOOR} y2={FLOOR} stroke={C.line} strokeWidth={3} />
              {Array.from({ length: 9 }, (_, i) => (
                <line key={i} x1={-200 + i * 300} y1={FLOOR} x2={-900 + i * 450} y2={1300} stroke={C.line} strokeWidth={1.5} opacity={0.5} />
              ))}
              <polyline
                points={`${GAP_X},${FLOOR} ${GAP_X - 14},${FLOOR + 40} ${GAP_X + 10},${FLOOR + 90} ${GAP_X - 8},${FLOOR + 160} ${GAP_X + 6},${FLOOR + 260}`}
                fill="none"
                stroke="#050A1A"
                strokeWidth={4}
                opacity={crack * (1 - open)}
              />
              <polygon points={`${GAP_X - gw / 2},${FLOOR} ${GAP_X + gw / 2},${FLOOR} ${GAP_X + gw * 0.35},1400 ${GAP_X - gw * 0.35},1400`} fill="url(#chasm)" />
              {Array.from({ length: 10 }, (_, i) => {
                const t0 = 134 + random(`peb${i}`) * 14;
                const fall = at(f, [t0, t0 + 20], [0, 1], Easing.in(Easing.quad));
                return (
                  <circle
                    key={i}
                    cx={GAP_X + (random(`pbx${i}`) - 0.5) * 200}
                    cy={FLOOR + fall * 420}
                    r={3 + random(`pbr${i}`) * 5}
                    fill={C.line}
                    opacity={at(f, [t0, t0 + 2, t0 + 16, t0 + 20], [0, 1, 1, 0])}
                  />
                );
              })}
              {/* The board, behind the professor. */}
              <rect x={1300} y={200} width={460} height={270} rx={10} fill={C.white} opacity={0.08} />
              <rect x={1300} y={200} width={460} height={270} rx={10} fill="none" stroke={C.line} strokeWidth={3} />
              <ellipse cx={460} cy={600} rx={420} ry={240} fill="url(#spotL)" opacity={classGlow} />
              <ellipse cx={1530} cy={560} rx={300} ry={300} fill="url(#spotL)" opacity={profGlow} />
            </g>
            {/* The round appears behind, as the scene becomes the mark. */}
            <circle cx={960} cy={470} r={310} fill={C.round} opacity={m} transform={`translate(960 470) scale(${0.6 + 0.4 * m}) translate(-960 -470)`} />
            {/* The class: heads facing the professor. They fold into the left stem. */}
            {CLASS.map((h, i) => {
              const bounce = Math.sin(at(f, [36 + h.k * 3 + (i % 3), 50 + h.k * 3 + (i % 3)], [0, Math.PI])) * 14;
              const tx = STEM_L.x + STEM_L.w / 2;
              const ty = STEM_L.y + 40 + (i / CLASS.length) * (STEM_L.h - 80);
              const x = h.x + (tx - h.x) * m;
              const y = h.y - bounce + (ty - h.y) * m;
              const r = h.r * (1 - 0.6 * m);
              return (
                <g key={i} opacity={1 - at(f, [176, 186], [0, 1])}>
                  {/* In profile, looking at the professor; plain white once they fold into the stem. */}
                  <Person x={x} y={y} r={r} look={lookOf(`c${i}`)} turn={1} side={1} opacity={1 - m} />
                  <circle cx={x} cy={y} r={r} fill={C.white} opacity={m} />
                </g>
              );
            })}
            <rect x={STEM_L.x} y={STEM_L.y} width={STEM_L.w} height={STEM_L.h} rx={40} fill={C.white} opacity={at(f, [172, 186], [0, 1])} />
            {/* The professor at the board, turned to the class. Becomes the right stem only as the scene folds. */}
            <Professor x={1530} y={470} r={58} side={-1} opacity={1 - at(f, [158, 170], [0, 1])} />
            <rect x={profX} y={profY} width={profW} height={profH} rx={profW / 2} fill={C.white} opacity={at(f, [158, 168], [0, 1])} />
          </svg>
        </AbsoluteFill>
        <AbsoluteFill style={{ fontFamily: FONT, fontWeight: 800, fontSize: 76, color: C.text, letterSpacing: "-0.02em", textShadow: "0 4px 30px rgba(5,10,26,0.9)" }}>
          <div style={{ position: "absolute", left: sx(460) - 300, top: sy(470) - 100, width: 600, textAlign: "center", ...label(36) }}>The class</div>
          <div style={{ position: "absolute", left: sx(1530) - 300, top: sy(190) - 100, width: 600, textAlign: "center", ...label(93) }}>The professor</div>
        </AbsoluteFill>
      </AbsoluteFill>
      <Caption from={130} to={170}>And in between… a gap</Caption>
    </AbsoluteFill>
  );
};
