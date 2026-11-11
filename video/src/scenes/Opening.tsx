import React from "react";
import { AbsoluteFill, Easing, random, useCurrentFrame } from "remotion";
import { Backdrop, Caption, Warp, shake } from "../common";
import { at, sinePath } from "../logo";
import { C, SCENES } from "../theme";
import { Hall } from "../world";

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
  // The view closes to a point: you shrink away. The next scene opens from that point.
  const r = 2 + iris * 1500;
  const icy = 540;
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
            <g transform={`translate(960 540) scale(${punch * (0.45 + 0.55 * iris)}) translate(-960 -540)`}>
              <Hall camZ={at(f, [0, 110], [0, 0.5])} turn={(i) => at(f, [turnAt(i), turnAt(i) + 7], [0, 1], Easing.out(Easing.cubic))} eyes={eyes} />
              {/* The light finds you. */}
              <rect x={-2000} y={-1500} width={5920} height={4080} fill="url(#spot)" opacity={at(f, [4, 30], [0, 1])} />
            </g>
          </g>
          <circle cx={960} cy={icy} r={r} fill="none" stroke={C.line} strokeWidth={2} opacity={at(f, [110, 120], [0, 1])} />
        </svg>
      </AbsoluteFill>
      <Caption from={42} to={end}>30 heads turn around. At once</Caption>
    </AbsoluteFill>
  );
};

