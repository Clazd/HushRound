import React from "react";
import { AbsoluteFill, Easing, random, useCurrentFrame } from "remotion";
import { ASKER, Backdrop, Caption, SEATS } from "../common";
import { Round, STEM_L, STEM_R, Stage, Stems, Wave, at, sinePath } from "../logo";
import { C, FONT, SCENES } from "../theme";

const CX = 960;
const CY = 470;
const SIZE = 640;

const Seat: React.FC<{ x: number; y: number; r?: number; fill?: string; opacity?: number }> = ({ x, y, r = 1.35, fill = C.muted, opacity = 1 }) => (
  <circle cx={x} cy={y} r={r} fill={fill} opacity={opacity} />
);

/** 1. A class: a round fills with seats. One student has a question, and swallows it. */
export const Silence: React.FC = () => {
  const f = useCurrentFrame();
  const asker = SEATS[ASKER];
  const lit = at(f, [84, 96, 138, 156], [0, 1, 1, 0]);
  const tryWave = at(f, [92, 110, 126, 146], [0, 1, 1, 0]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={CX} cy={CY} size={SIZE}>
        <Round draw={at(f, [0, 40], [0, 1])} opacity={at(f, [20, 56], [0, 1])} />
        {SEATS.map((s, i) => {
          const t = 24 + random(`seat${i}`) * 40;
          return <Seat key={i} x={s.x} y={s.y} opacity={at(f, [t, t + 14], [0, 0.85])} r={1.35 * at(f, [t, t + 14], [0.4, 1], Easing.out(Easing.back(2)))} />;
        })}
        <Seat x={asker.x} y={asker.y} fill={C.amber} opacity={lit} r={1.35 + 0.5 * lit} />
        {/* The question tries to rise, then shrinks back. */}
        <path
          d={sinePath(asker.x - 3, asker.y - 4 - 2 * tryWave, 6, 1.1 * tryWave, f / 3, 1.5)}
          fill="none"
          stroke={C.amber}
          strokeWidth={0.8}
          strokeLinecap="round"
          opacity={tryWave}
        />
      </Stage>
      <Caption from={100} to={SCENES.silence}>The one question nobody asks</Caption>
    </AbsoluteFill>
  );
};

/** 2. A spotlight sweeps the room; the student who almost spoke shrinks away from it. */
export const Seen: React.FC = () => {
  const f = useCurrentFrame();
  const asker = SEATS[ASKER];
  const sx = at(f, [0, 34, 48], [8, 46, asker.x]);
  const sy = at(f, [0, 34, 48], [26, 40, asker.y]);
  const found = at(f, [48, 60], [0, 1]);
  const shrink = at(f, [98, 124], [1, 0.45]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={CX} cy={CY} size={SIZE}>
        <defs>
          <radialGradient id="spot">
            <stop offset="0" stopColor="#FFF6DD" stopOpacity={0.55} />
            <stop offset="0.6" stopColor="#FFF6DD" stopOpacity={0.12} />
            <stop offset="1" stopColor="#FFF6DD" stopOpacity={0} />
          </radialGradient>
          <clipPath id="room">
            <circle cx={32} cy={32} r={31} />
          </clipPath>
        </defs>
        <Round />
        {/* The room darkens as the light comes on. */}
        <circle cx={32} cy={32} r={31} fill="#050A1A" opacity={at(f, [0, 20], [0, 0.45])} />
        {SEATS.map((s, i) => {
          // Everyone leans, very slightly, towards the one in the light.
          const lean = i === ASKER ? 0 : found * 0.06;
          return <Seat key={i} x={s.x + (asker.x - s.x) * lean} y={s.y + (asker.y - s.y) * lean} opacity={0.85} />;
        })}
        <Seat x={asker.x} y={asker.y} fill={C.amber} r={1.35 * (1 + 0.4 * found) * shrink + 0.01} opacity={0.4 + 0.6 * found} />
        <g clipPath="url(#room)">
          <circle cx={sx} cy={sy} r={9} fill="url(#spot)" opacity={at(f, [4, 18, 112, 134], [0, 1, 1, 0])} />
        </g>
      </Stage>
      <Caption from={42} to={SCENES.seen}>30 heads turn around. At once</Caption>
    </AbsoluteFill>
  );
};

/** Where each seat lands inside the left stem. */
const stemSlot = (i: number) => {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: STEM_L.x + 2.4 + col * 3.2, y: STEM_L.y + 2.6 + row * 2.2 };
};

/** 3. The students gather into one stem: the class. The professor rises opposite. A gap between them. */
export const TwoPeople: React.FC = () => {
  const f = useCurrentFrame();
  const solid = at(f, [40, 56], [0, 1]);
  const labelClass = at(f, [38, 52], [0, 1]);
  const labelProf = at(f, [92, 106], [0, 1]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={CX} cy={CY} size={SIZE}>
        <Round />
        {SEATS.map((s, i) => {
          const d = random(`gather${i}`) * 26;
          const p = at(f, [d * 0.5, 34 + d * 0.5], [0, 1]);
          const t = stemSlot(i);
          return <Seat key={i} x={s.x + (t.x - s.x) * p} y={s.y + (t.y - s.y) * p} fill={i === ASKER ? C.amber : C.muted} opacity={0.85 * (1 - solid)} r={1.2} />;
        })}
        <Stems left={solid} right={at(f, [66, 76], [0, 1])} rightGrow={at(f, [72, 104], [0, 1], Easing.out(Easing.back(1.4)))} />
        {/* The gap. */}
        <line x1={28.5} x2={35.5} y1={32} y2={32} stroke={C.muted} strokeWidth={0.35} strokeDasharray="0.8 0.8" opacity={at(f, [134, 150], [0, 0.8])} />
      </Stage>
      <AbsoluteFill style={{ fontFamily: FONT, fontSize: 48, fontWeight: 700, color: C.muted }}>
        <div style={{ position: "absolute", right: 1920 - (CX - SIZE / 2) + 40, top: CY - 30, opacity: labelClass, textAlign: "right" }}>The class</div>
        <div style={{ position: "absolute", left: CX + SIZE / 2 + 40, top: CY - 30, opacity: labelProf }}>The professor</div>
      </AbsoluteFill>
      <Caption from={132} to={SCENES.two}>And in between… a gap</Caption>
    </AbsoluteFill>
  );
};

const NAMES = ["Sara", "Omar", "Lina"];
const LANES = [25, 32, 39];

/** 4. Voices leave the class with names on them. In the middle they mix: the names fall away, one voice arrives. */
export const TheVoice: React.FC = () => {
  const f = useCurrentFrame();
  const ring = at(f, [100, 116, 186, 200], [0, 1, 1, 0]);
  const merged = at(f, [182, 208], [0, 1]);
  const received = at(f, [206, 216, 226, 231], [0, 1, 1, 0.6]);
  // Lean in on the gap where the voices travel, then step back.
  const zoom = at(f, [0, 30, 196, 226], [SIZE, 1300, 1300, SIZE]);
  const zy = at(f, [0, 30, 196, 226], [CY, 540, 540, CY]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={CX} cy={zy} size={zoom}>
        <Round />
        <Stems />
        {/* The mixing ring. */}
        <circle
          cx={32}
          cy={32}
          r={6.5}
          fill="none"
          stroke={C.amber}
          strokeWidth={0.35}
          strokeDasharray="1.2 1"
          strokeDashoffset={-f / 8}
          opacity={ring * 0.8}
        />
        {NAMES.map((name, i) => {
          const start = 62 + i * 10;
          const go = at(f, [start, start + 50], [0, 1]);
          const into = at(f, [126, 158], [0, 1]);
          const x = STEM_L.x + STEM_L.w + 0.6 + go * 1.2 - into * 0;
          const y = LANES[i] + (32 - LANES[i]) * into;
          const len = 4.5 * go * (1 - into * 0.7);
          return (
            <g key={name} opacity={at(f, [start, start + 10, 188, 202], [0, 1, 1, 0])}>
              <path d={sinePath(x, y, len, 0.9, -f / 2.5 + i, 1.5)} fill="none" stroke={C.amber} strokeWidth={0.7} strokeLinecap="round" />
              {/* The name, letter by letter: in the ring, each letter drifts off and fades. */}
              <text x={x + 0.2} y={y - 2.2} fontFamily={FONT} fontWeight={700} fontSize={2.3} fill={C.text}>
                {name.split("").map((ch, j) => {
                  const scatter = at(f, [166 + j * 3, 192 + j * 3], [0, 1]);
                  return (
                    <tspan key={j} dx={j === 0 ? 0 : 0.05} dy={j === 0 ? -scatter * 3 * random(`n${i}${j}`) : 0} opacity={1 - scatter}>
                      {ch}
                    </tspan>
                  );
                })}
              </text>
            </g>
          );
        })}
        {/* One voice reaches the professor: no name on it. */}
        <Wave f={1} draw={merged} />
        <rect
          x={STEM_R.x - 0.8}
          y={STEM_R.y - 0.8}
          width={STEM_R.w + 1.6}
          height={STEM_R.h + 1.6}
          rx={4.8}
          fill="none"
          stroke={C.amber}
          strokeWidth={0.6}
          opacity={received}
        />
      </Stage>
      <Caption from={116} to={SCENES.voice}>Your words, mixed. Your name, gone</Caption>
    </AbsoluteFill>
  );
};
