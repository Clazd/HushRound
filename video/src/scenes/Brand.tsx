import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { Backdrop, Dive } from "../common";
import { Logo, Round, Stage, Stems, Wave, at, voiceFactor } from "../logo";
import { C, FONT, SCENES } from "../theme";

const ease = Easing.bezier(0.16, 1, 0.3, 1);

/** Soft light rays turning behind the mark. */
const Rays: React.FC<{ cx: number; cy: number; opacity: number; spin: number }> = ({ cx, cy, opacity, spin }) => (
  <AbsoluteFill
    style={{
      opacity,
      background: `repeating-conic-gradient(from ${spin}deg at ${cx}px ${cy}px, rgba(245,181,68,0.16) 0deg 7deg, transparent 7deg 22deg)`,
      maskImage: `radial-gradient(circle at ${cx}px ${cy}px, black 0%, transparent 62%)`,
      WebkitMaskImage: `radial-gradient(circle at ${cx}px ${cy}px, black 0%, transparent 62%)`,
    }}
  />
);

/** 5. Everything settles into the mark with a shockwave. The wave starts to talk. */
export const LogoReveal: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.logo;
  const cy = at(f, [0, 22], [470, 400], Easing.out(Easing.cubic));
  const size = at(f, [0, 10, 26], [640, 540, 500], Easing.out(Easing.back(2)));
  const wave = at(f, [2, 30], [0, 1], Easing.out(Easing.cubic));
  return (
    <AbsoluteFill>
      <Backdrop />
      <Dive cx={960} cy={400} total={end} outFrames={16}>
        <Rays cx={960} cy={cy} opacity={at(f, [4, 30], [0, 1])} spin={f * 0.6} />
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <circle cx={960} cy={cy} r={250 + wave * 650} fill="none" stroke={C.amber} strokeWidth={10 * (1 - wave)} opacity={(1 - wave) * 0.8} />
        </svg>
        <Stage cx={960} cy={cy} size={size}>
          <Round />
          <Stems />
          <Wave f={f < 8 ? 1 : voiceFactor(f - 8, "reveal")} />
        </Stage>
        <AbsoluteFill style={{ alignItems: "center", fontFamily: FONT }}>
          <div style={{ position: "absolute", top: 690, display: "flex", fontSize: 150, fontWeight: 800, color: C.text, letterSpacing: "-0.03em" }}>
            {"HushRound".split("").map((ch, i) => (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  opacity: interpolate(f, [12 + i * 2, 22 + i * 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
                  translate: `0px ${interpolate(f, [12 + i * 2, 30 + i * 2], [60, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2.2)) })}px`,
                }}
              >
                {ch}
              </span>
            ))}
          </div>
          <div
            style={{
              position: "absolute",
              top: 890,
              fontSize: 60,
              fontWeight: 400,
              color: C.muted,
              opacity: interpolate(f, [54, 70], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }),
              translate: `0px ${interpolate(f, [54, 74], [24, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease })}px`,
            }}
          >
            Say it straight. Stay unseen
          </div>
        </AbsoluteFill>
      </Dive>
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
  // Words land with a small overshoot, like they're said with conviction.
  const punch = (d: number) => ({
    display: "inline-block",
    opacity: interpolate(f, [d, d + 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
    scale: String(interpolate(f, [d, d + 14], [1.6, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) })),
  });
  const show = (d: number) => ({
    opacity: interpolate(f, [d, d + 14], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease }),
    translate: `0px ${interpolate(f, [d, d + 18], [20, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease })}px`,
  });
  // The mark answers its own name.
  const size = 520 * at(f, [100, 108, 124], [1, 1.1, 1], Easing.out(Easing.back(2)));
  return (
    <AbsoluteFill style={{ opacity: out }}>
      <Backdrop />
      <Dive cx={960} cy={380} total={end} inFrames={18}>
        <Rays cx={960} cy={380} opacity={at(f, [10, 40], [0, 0.8])} spin={f * 0.5} />
        <Stage cx={960} cy={380} size={size}>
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
              opacity: interpolate(f, [12, 26, 90, 102], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
              translate: `0px ${interpolate(f, [12, 30], [24, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease })}px`,
            }}
          >
            Honest feedback, from every seat
          </div>
          <div style={{ position: "absolute", top: 680, display: "flex", gap: 36, fontSize: 132, fontWeight: 800, color: C.text, letterSpacing: "-0.03em" }}>
            <span style={punch(128)}>Scan.</span>
            <span style={punch(158)}>Speak.</span>
            <span style={{ ...punch(179), color: C.amber }}>Stay unseen</span>
          </div>
          <div style={{ position: "absolute", top: 870, fontSize: 52, fontWeight: 700, color: C.muted, ...show(198) }}>hush-round.vercel.app</div>
        </AbsoluteFill>
      </Dive>
    </AbsoluteFill>
  );
};
