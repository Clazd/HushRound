import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import { ASKER, Backdrop, Caption, SEATS } from "../common";
import { Round, STEM_L, STEM_R, Stage, Stems, Wave, at, sinePath } from "../logo";
import { C, FONT, SCENES } from "../theme";

const CX = 960;
const CY = 470;
const SIZE = 640;

/** Where each seat lands inside the left stem. */
const stemSlot = (i: number) => {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return { x: STEM_L.x + 2.4 + col * 3.2, y: STEM_L.y + 2.6 + row * 2.2 };
};

/** A seat on its way into the stem: it swings round the room on an arc. */
const flight = (i: number, p: number) => {
  const s = SEATS[i];
  const t = stemSlot(i);
  const e = Easing.inOut(Easing.cubic)(Math.min(1, Math.max(0, p)));
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.sin(e * Math.PI) * (3 + random(`bend${i}`) * 4);
  return { x: s.x + dx * e - (dy / len) * bend, y: s.y + dy * e + (dx / len) * bend };
};

/** 3. The students sweep into one stem: the class. The professor rises in a beam opposite. A gap between them. */
export const TwoPeople: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.two;
  const solid = at(f, [40, 54], [0, 1]);
  const flash = at(f, [40, 46, 70], [0, 1, 0]);
  const beam = at(f, [62, 74, 104, 124], [0, 1, 1, 0]);
  const slide = (from: number, d: number) => interpolate(f, [from, from + 18], [d, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(1.6)) });
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={CX} cy={CY} size={at(f, [0, 60, 150, end], [SIZE, 700, 700, SIZE])} rotate={at(f, [0, 90, end], [0, -3, 0])}>
        <defs>
          <clipPath id="roundClip">
            <circle cx={32} cy={32} r={31} />
          </clipPath>
          <linearGradient id="beam" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#FFF4D6" stopOpacity={0.4} />
            <stop offset="1" stopColor="#FFF4D6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <Round />
        <rect x={STEM_R.x - 1.5} y={0} width={STEM_R.w + 3} height={64} fill="url(#beam)" opacity={beam} clipPath="url(#roundClip)" />
        {SEATS.map((s, i) => {
          const d = random(`gather${i}`) * 13;
          const p = at(f, [d, 34 + d], [0, 1], (x) => x);
          const fill = i === ASKER ? C.amber : C.muted;
          // Two fading ghosts trail each seat: motion you can see.
          return (
            <g key={i} opacity={0.85 * (1 - solid)}>
              {[0.12, 0.06].map((lag, k) => {
                const g = flight(i, p - lag);
                return p > lag && p < 1 ? <circle key={k} cx={g.x} cy={g.y} r={1.2 * (0.55 + k * 0.2)} fill={fill} opacity={0.25 + k * 0.2} /> : null;
              })}
              <circle cx={flight(i, p).x} cy={flight(i, p).y} r={1.2} fill={fill} />
            </g>
          );
        })}
        <Stems left={solid} right={at(f, [66, 76], [0, 1])} rightGrow={at(f, [72, 104], [0, 1], Easing.out(Easing.back(1.6)))} />
        <rect x={STEM_L.x - 1} y={STEM_L.y - 1} width={STEM_L.w + 2} height={STEM_L.h + 2} rx={5} fill="none" stroke={C.white} strokeWidth={0.8} opacity={flash} />
        {/* The gap. */}
        <line
          x1={28.5}
          x2={35.5}
          y1={32}
          y2={32}
          stroke={C.muted}
          strokeWidth={0.4}
          strokeDasharray="0.8 0.8"
          strokeDashoffset={-f / 10}
          opacity={at(f, [134, 150], [0, 0.9])}
        />
      </Stage>
      <AbsoluteFill style={{ fontFamily: FONT, fontSize: 52, fontWeight: 700, color: C.text }}>
        <div style={{ position: "absolute", right: 1920 - (CX - 350) + 40, top: CY - 32, textAlign: "right", opacity: at(f, [38, 50], [0, 1]), translate: `${slide(38, -80)}px 0px` }}>
          The class
        </div>
        <div style={{ position: "absolute", left: CX + 350 + 40, top: CY - 32, opacity: at(f, [92, 104], [0, 1]), translate: `${slide(92, 80)}px 0px` }}>The professor</div>
      </AbsoluteFill>
      <Caption from={132} to={end}>And in between… a gap</Caption>
    </AbsoluteFill>
  );
};

const NAMES = ["Sara", "Omar", "Lina"];
const LANES = [25, 32, 39];

/** 4. Voices leave the class with names on them. In the middle they mix: the names tumble away, one voice arrives. */
export const TheVoice: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.voice;
  const ring = at(f, [100, 116, 186, 200], [0, 1, 1, 0]);
  const merged = at(f, [182, 206], [0, 1], Easing.inOut(Easing.cubic));
  const received = at(f, [204, 214, 226, end], [0, 1, 1, 0.6]);
  // Lean in on the gap where the voices travel (with a slight tilt), then step back.
  const zoom = at(f, [0, 30, 196, 226], [SIZE, 1300, 1300, SIZE]);
  const zy = at(f, [0, 30, 196, 226], [CY, 540, 540, CY]);
  const tilt = at(f, [0, 30, 196, 226], [0, -4, -4, 0]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={CX} cy={zy} size={zoom} rotate={tilt}>
        <Round />
        <Stems />
        {/* The mixing ring, turning. */}
        <circle cx={32} cy={32} r={6.5} fill="none" stroke={C.amber} strokeWidth={0.35} strokeDasharray="1.2 1" strokeDashoffset={-f / 5} opacity={ring * 0.85} />
        <circle cx={32} cy={32} r={6.5 * at(f, [116, 186], [1, 0.4])} fill={C.amber} opacity={ring * 0.08} />
        {NAMES.map((name, i) => {
          const start = 62 + i * 10;
          const go = at(f, [start, start + 50], [0, 1]);
          const into = at(f, [126, 158], [0, 1]);
          const x = STEM_L.x + STEM_L.w + 0.6 + go * 1.2;
          const y = LANES[i] + (32 - LANES[i]) * into;
          const len = 4.5 * go * (1 - into * 0.7);
          const d = sinePath(x, y, len, 0.9, -f / 2.2 + i, 1.5);
          return (
            <g key={name} opacity={at(f, [start, start + 10, 188, 202], [0, 1, 1, 0])}>
              <path d={d} fill="none" stroke={C.amber} strokeWidth={1.8} strokeLinecap="round" opacity={0.18} />
              <path d={d} fill="none" stroke={C.amber} strokeWidth={0.7} strokeLinecap="round" />
              {/* The name, letter by letter: each letter tumbles off and fades. */}
              <text x={x + 0.2} y={y - 2.2} fontFamily={FONT} fontWeight={700} fontSize={2.3} fill={C.text}>
                {name.split("").map((ch, j) => {
                  const scatter = at(f, [166 + j * 3, 194 + j * 3], [0, 1], Easing.in(Easing.quad));
                  return (
                    <tspan
                      key={j}
                      dx={j === 0 ? 0 : 0.05 + scatter * (random(`nx${i}${j}`) - 0.3) * 3}
                      dy={j === 0 ? -scatter * 3 * random(`n${i}${j}`) : -scatter * (random(`ny${i}${j}`) - 0.5) * 3}
                      rotate={scatter * (random(`nr${i}${j}`) - 0.5) * 220}
                      opacity={1 - scatter}
                    >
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
        <rect x={STEM_R.x - 0.8} y={STEM_R.y - 0.8} width={STEM_R.w + 1.6} height={STEM_R.h + 1.6} rx={4.8} fill="none" stroke={C.amber} strokeWidth={0.6} opacity={received} />
      </Stage>
      <AbsoluteFill style={{ backgroundColor: "#FFF4D6", opacity: at(f, [203, 207, 222], [0, 0.28, 0]) }} />
      <Caption from={116} to={end}>Your words, mixed. Your name, gone</Caption>
    </AbsoluteFill>
  );
};
