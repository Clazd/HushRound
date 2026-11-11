import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import { Backdrop, ModePanel } from "../common";
import { Logo, Round, STEM_L, STEM_R, Stage, Stems, Wave, at, voiceFactor } from "../logo";
import { C, FONT, SCENES } from "../theme";

const ease = Easing.bezier(0.16, 1, 0.3, 1);

/** 5. Everything settles into the mark. The wave starts to talk. */
export const LogoReveal: React.FC = () => {
  const f = useCurrentFrame();
  const cy = at(f, [0, 26], [470, 400]);
  const size = at(f, [0, 26], [640, 500]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={960} cy={cy} size={size}>
        <Round />
        <Stems />
        <Wave f={f < 8 ? 1 : voiceFactor(f - 8, "reveal")} />
      </Stage>
      <AbsoluteFill style={{ alignItems: "center", fontFamily: FONT }}>
        <div
          style={{
            position: "absolute",
            top: 700,
            fontSize: 150,
            fontWeight: 800,
            color: C.text,
            letterSpacing: "-0.03em",
            opacity: interpolate(f, [14, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }),
            translate: `0px ${interpolate(f, [14, 38], [30, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease })}px`,
          }}
        >
          HushRound
        </div>
        <div
          style={{
            position: "absolute",
            top: 890,
            fontSize: 60,
            fontWeight: 400,
            color: C.muted,
            opacity: interpolate(f, [54, 74], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }),
          }}
        >
          Say it straight. Stay unseen
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const LOGO_X = 540;
const LOGO_Y = 540;
const LOGO_SIZE = 760;

/** 6a. Questions leave the class; the class votes; only the one most agree with crosses to the professor. */
export const LiveQuestions: React.FC = () => {
  const f = useCurrentFrame();
  const votes = [0.38, 0.92, 0.27];
  const lanes = [24, 32, 40];
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={LOGO_X} cy={LOGO_Y} size={LOGO_SIZE}>
        <Round />
        <Stems />
        {/* The class's line: only questions with enough agreement cross it. */}
        <line x1={32} x2={32} y1={18} y2={46} stroke={C.amber} strokeWidth={0.3} strokeDasharray="1 0.8" opacity={at(f, [6, 20], [0, 0.7])} />
        {lanes.map((y, i) => {
          const start = 16 + i * 8;
          const out = at(f, [start, start + 20], [0, 1], Easing.out(Easing.back(1.6)));
          const v = at(f, [50, 96], [0, votes[i]]);
          const pass = i === 1 ? at(f, [106, 136], [0, 1]) : 0;
          const fail = i !== 1 ? at(f, [100, 120], [0, 1]) : 0;
          const x = 29.6 + pass * 11.4;
          const r = 2.4;
          const c = 2 * Math.PI * (r + 0.7);
          return (
            <g key={i} opacity={out * (1 - fail) * (1 - at(f, [134, 146], [0, 1]) * (i === 1 ? 1 : 0))}>
              <circle cx={x} cy={y + fail * 3} r={r * out} fill={C.amber} />
              <text x={x} y={y + 0.95 + fail * 3} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={2.8} fill={C.navy}>
                ?
              </text>
              {/* Agreement fills the ring around the question. */}
              <circle
                cx={x}
                cy={y + fail * 3}
                r={r + 0.7}
                fill="none"
                stroke={C.white}
                strokeWidth={0.35}
                strokeDasharray={c}
                strokeDashoffset={c * (1 - v)}
                transform={`rotate(-90 ${x} ${y + fail * 3})`}
              />
            </g>
          );
        })}
        <rect
          x={STEM_R.x - 0.8}
          y={STEM_R.y - 0.8}
          width={STEM_R.w + 1.6}
          height={STEM_R.h + 1.6}
          rx={4.8}
          fill="none"
          stroke={C.amber}
          strokeWidth={0.6}
          opacity={at(f, [134, 144, 155, 165], [0, 1, 1, 0])}
        />
      </Stage>
      <ModePanel when="During class" title="Live questions" text="Only what the class agrees on reaches the screen." end={SCENES.live} />
    </AbsoluteFill>
  );
};

/** 6b. Comments fall into the round and swirl together; then all of them reach the professor at once. */
export const AfterClass: React.FC = () => {
  const f = useCurrentFrame();
  const n = 9;
  const release = at(f, [74, 88], [0, 1]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={LOGO_X} cy={LOGO_Y} size={LOGO_SIZE}>
        <Round />
        <Stems />
        {Array.from({ length: n }, (_, i) => {
          const start = 4 + i * 4;
          const enter = at(f, [start, start + 22], [0, 1]);
          // Mixing: everyone loops through the gap together, so no one's place gives them away.
          const angle = (i / n) * Math.PI * 2 + f / 14;
          const ox = 32 + Math.cos(angle) * 2.4;
          const oy = 32 + Math.sin(angle) * 11;
          const sx = STEM_L.x + STEM_L.w;
          const sy = STEM_L.y + 4 + (i % 5) * 6;
          const tx = STEM_R.x + 4;
          const ty = STEM_R.y + 4 + i * 3.2;
          const x = sx + (ox - sx) * enter + (tx - ox) * release;
          const y = sy + (oy - sy) * enter + (ty - oy) * release;
          return (
            <g key={i} opacity={enter * (1 - at(f, [88, 96], [0, 1]))}>
              <rect x={x - 1.6} y={y - 1.05} width={3.2} height={2.1} rx={0.5} fill={C.white} />
              <line x1={x - 1} x2={x + 0.9 - random(`l${i}`) * 0.8} y1={y - 0.2} y2={y - 0.2} stroke={C.round} strokeWidth={0.28} />
              <line x1={x - 1} x2={x + 0.3} y1={y + 0.45} y2={y + 0.45} stroke={C.round} strokeWidth={0.28} />
            </g>
          );
        })}
        {/* All of them, at the same moment. */}
        <rect
          x={STEM_R.x - 0.8}
          y={STEM_R.y - 0.8}
          width={STEM_R.w + 1.6}
          height={STEM_R.h + 1.6}
          rx={4.8}
          fill="none"
          stroke={C.amber}
          strokeWidth={0.6}
          opacity={at(f, [86, 96, 125, 147], [0, 1, 1, 0])}
        />
        <circle cx={41} cy={32} r={at(f, [86, 110], [0, 16])} fill="none" stroke={C.amber} strokeWidth={0.4} opacity={at(f, [86, 110], [0.9, 0])} />
      </Stage>
      <ModePanel when="End of a lecture" title="After class" text="Every comment appears at the same moment." end={SCENES.after} />
    </AbsoluteFill>
  );
};

const starPath = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`);
  }
  return `M${pts.join(" L")} Z`;
};

/** 6c. Ratings fly into a locked box; it opens only towards the presenter. */
export const Presentations: React.FC = () => {
  const f = useCurrentFrame();
  const open = at(f, [96, 110], [0, 1]);
  const beam = at(f, [104, 124], [0, 1]);
  const lx = 32;
  const ly = 23;
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={LOGO_X} cy={LOGO_Y} size={LOGO_SIZE}>
        <Round />
        <Stems />
        {/* The presenter. */}
        <rect
          x={STEM_R.x - 0.8}
          y={STEM_R.y - 0.8}
          width={STEM_R.w + 1.6}
          height={STEM_R.h + 1.6}
          rx={4.8}
          fill="none"
          stroke={C.amber}
          strokeWidth={0.6}
          opacity={at(f, [6, 20], [0, 0.6]) + beam * 0.4}
        />
        {Array.from({ length: 5 }, (_, i) => {
          const start = 40 + i * 7;
          const p = at(f, [start, start + 34], [0, 1]);
          const sx = STEM_L.x + STEM_L.w + 0.5;
          const sy = 30 + i * 3;
          const x = sx + (lx - sx) * p;
          const y = sy + (ly + 2 - sy) * p - Math.sin(p * Math.PI) * 8;
          return <path key={i} d={starPath(x, y, 2.2)} fill={C.amber} opacity={at(f, [start, start + 5, start + 30, start + 36], [0, 1, 1, 0])} />;
        })}
        {/* The lock. */}
        <g opacity={at(f, [8, 22], [0, 1])}>
          <path
            d={`M${lx - 2} ${ly} v-2 a2 2 0 0 1 4 0 v${-0 - open * 1.6 + 2}`}
            fill="none"
            stroke={C.white}
            strokeWidth={0.7}
            strokeLinecap="round"
            transform={`translate(0 ${-open * 1.2})`}
          />
          <rect x={lx - 3} y={ly} width={6} height={4.6} rx={0.9} fill={C.white} />
          <circle cx={lx} cy={ly + 2.1} r={0.6} fill={C.round} />
        </g>
        {/* Only towards the presenter. */}
        <path
          d={`M${lx + 3} ${ly + 2.3} Q ${lx + 6} ${ly + 3} ${STEM_R.x} ${ly + 6}`}
          fill="none"
          stroke={C.amber}
          strokeWidth={0.6}
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1 - beam}
          opacity={beam > 0.001 ? 1 : 0}
        />
      </Stage>
      <ModePanel when="Presentation day" title="Presentations" text="Only the presenter sees their feedback." end={SCENES.present} />
    </AbsoluteFill>
  );
};

/**
 * 7. The mark, talking. Timed to the voice: "honest feedback, from every seat"
 * (8–60), "HushRound" (106), "scan" (131), "speak" (161), "stay unseen" (182).
 */
export const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.outro;
  const out = interpolate(f, [end - 34, end], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const show = (d: number) => ({
    opacity: interpolate(f, [d, d + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }),
    translate: `0px ${interpolate(f, [d, d + 18], [20, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease })}px`,
  });
  // The mark answers its own name.
  const pop = at(f, [0, 30], [460, 520], Easing.out(Easing.back(1.5))) * at(f, [100, 108, 124], [1, 1.08, 1]);
  return (
    <AbsoluteFill style={{ opacity: out }}>
      <Backdrop />
      <Stage cx={960} cy={380} size={pop}>
        <Logo frame={f} seed="outro" />
      </Stage>
      <AbsoluteFill style={{ alignItems: "center", fontFamily: FONT }}>
        <div
          style={{
            position: "absolute",
            top: 700,
            fontSize: 84,
            fontWeight: 700,
            color: C.text,
            opacity: interpolate(f, [6, 20, 90, 102], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
          }}
        >
          Honest feedback, from every seat
        </div>
        <div style={{ position: "absolute", top: 680, display: "flex", gap: 36, fontSize: 132, fontWeight: 800, color: C.text, letterSpacing: "-0.03em" }}>
          <span style={show(127)}>Scan.</span>
          <span style={show(157)}>Speak.</span>
          <span style={show(178)}>Stay unseen</span>
        </div>
        <div style={{ position: "absolute", top: 870, fontSize: 52, fontWeight: 700, color: C.amber, ...show(196) }}>hush-round.vercel.app</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
