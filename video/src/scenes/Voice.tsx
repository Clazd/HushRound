import React from "react";
import { AbsoluteFill, Easing, random, useCurrentFrame } from "remotion";
import { Backdrop, Caption } from "../common";
import { Round, Stage, Stems, Wave, at } from "../logo";
import { C, SCENES } from "../theme";
import { CommentCard, Phone, WriteScreen, typed } from "../world";

/**
 * 4. HushRound closes the gap. Students type on their phones; the comments
 * fly into the round and swirl with everyone else's; the name tags burn off;
 * everything folds back into the mark.
 *
 * Timed to the voice: "closes that gap" (10–45), "You speak" (71),
 * "mixed with everyone else's" (115–147), "your name just disappears" (166–207).
 */
const STUDENTS = [
  { name: "Sara", text: "Can you go slower on proofs?", tag: "Suggestion" },
  { name: "Omar", text: "Loved the live demo!", tag: "Praise" },
  { name: "Lina", text: "Example 3 lost me", tag: "Confusion" },
];
const OTHERS = [
  { text: "More practice problems, please", tag: "Suggestion" },
  { text: "Is this on the exam?", tag: "Question" },
  { text: "The diagrams really helped", tag: "Praise" },
  { text: "Slide 12 went too fast", tag: "Concern" },
  { text: "What's the difference from last week?", tag: "Question" },
];
const PROMPT = "What should I explain again?";
const PHONE_W = 290;
const PHONE_X = [50, 370, 690];
const PHONE_Y = 190;
const MIX = { x: 1420, y: 500 };

export const TheVoice: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.voice;

  // The mark: the wave closes the gap, then the round moves aside to become the mixer, then everything returns.
  const away = at(f, [42, 64], [0, 1], Easing.inOut(Easing.cubic)) * (1 - at(f, [204, 226], [0, 1], Easing.inOut(Easing.cubic)));
  const cx = 960 + (MIX.x - 960) * away;
  const cy = 470 + (MIX.y - 470) * away;
  const size = 640 - 60 * away;
  const markParts = 1 - at(f, [44, 58], [0, 1]) + at(f, [212, 226], [0, 1]);
  const bridge = at(f, [6, 34], [0, 1], Easing.inOut(Easing.cubic));
  const flash = at(f, [33, 37, 52], [0, 0.32, 0]);
  const mixer = at(f, [52, 70, 196, 214], [0, 1, 1, 0]);

  return (
    <AbsoluteFill>
      <Backdrop />
      <Stage cx={cx} cy={cy} size={size}>
        <Round />
        <g opacity={Math.min(1, markParts)}>
          <Stems />
          <Wave f={1} draw={f < 200 ? bridge : 1} />
          <path d="M18.5 32 C24 24.5 31 38 45.5 32" fill="none" stroke={C.amber} strokeWidth={9} strokeLinecap="round" opacity={bridge * 0.12 * (1 - at(f, [40, 56], [0, 1]))} />
        </g>
        {/* The mixer: the round turning. */}
        <circle cx={32} cy={32} r={27} fill="none" stroke={C.amber} strokeWidth={0.45} strokeDasharray="2 1.5" strokeDashoffset={-f / 3} opacity={mixer * 0.7} />
        <circle cx={32} cy={32} r={21} fill="none" stroke={C.line} strokeWidth={0.4} strokeDasharray="1 2" strokeDashoffset={f / 4} opacity={mixer} />
      </Stage>

      {/* Phones: three students write. */}
      {STUDENTS.map((s, i) => {
        const inT = at(f, [46 + i * 7, 70 + i * 7], [0, 1], Easing.out(Easing.back(1.4)));
        const outT = at(f, [196 + i * 4, 214 + i * 4], [0, 1], Easing.in(Easing.cubic));
        const x = PHONE_X[i] - 1200 * (1 - inT) - 1300 * outT;
        const sent = at(f, [112 + i * 6, 118 + i * 6], [0, 1]);
        return (
          <React.Fragment key={s.name}>
            <div
              style={{
                position: "absolute",
                left: x + PHONE_W / 2 - 60,
                top: PHONE_Y - 62,
                width: 120,
                textAlign: "center",
                fontFamily: "Atkinson Hyperlegible Next",
                fontWeight: 800,
                fontSize: 36,
                color: C.text,
              }}
            >
              {s.name}
            </div>
            <Phone x={x} y={PHONE_Y} width={PHONE_W} rotY={16 - i * 4} rotZ={(i - 1) * 2}>
              <WriteScreen prompt={PROMPT} typed={sent > 0.5 ? "" : typed(s.text, f, 72 + i * 4, 28)} caret={Math.floor(f / 8) % 2 === 0} />
            </Phone>
          </React.Fragment>
        );
      })}

      {/* The comments: from each phone into the swirl. Everyone else's join them. */}
      {[...STUDENTS.map((s, i) => ({ ...s, i, own: true })), ...OTHERS.map((o, j) => ({ ...o, name: undefined, i: j + 3, own: false }))].map((c) => {
        const start = c.own ? 112 + c.i * 6 : 118 + (c.i - 3) * 5;
        const fly = at(f, [start, start + 26], [0, 1], Easing.inOut(Easing.cubic));
        const sink = at(f, [196 + c.i * 2, 220], [0, 1], Easing.in(Easing.cubic));
        // From: the phone's text box (own) or off screen (others).
        const fromX = c.own ? PHONE_X[c.i] + 10 : 2100;
        const fromY = c.own ? PHONE_Y + 150 : 120 + random(`oy${c.i}`) * 800;
        // Orbit round the mixer.
        const angle = (c.i / 8) * Math.PI * 2 + (f - 120) * 0.045;
        const ox = MIX.x + Math.cos(angle) * 230 * (1 - sink) - 150;
        const oy = MIX.y + Math.sin(angle) * 175 * (1 - sink) - 40;
        const x = fromX + (ox - fromX) * fly;
        const y = fromY + (oy - fromY) * fly - Math.sin(fly * Math.PI) * 120;
        const scale = (1 - 0.42 * fly) * (1 - sink);
        const nameFly = c.own ? at(f, [166 + c.i * 7, 190 + c.i * 7], [0, 1], Easing.in(Easing.quad)) : 0;
        return (
          <div
            key={c.i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              transformOrigin: "0 0",
              transform: `scale(${scale}) rotate(${Math.sin(angle) * 6}deg)`,
              opacity: at(f, [start, start + 4], [0, 1]) * (1 - at(f, [214, 224], [0, 1])),
            }}
          >
            <CommentCard text={c.text} tag={c.tag} name={c.name} nameFly={nameFly} width={300} />
          </div>
        );
      })}

      {/* Sparks where the names burn off. */}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: 24 }, (_, i) => {
          const t0 = 168 + (i % 3) * 7 + random(`sp${i}`) * 8;
          const p = at(f, [t0, t0 + 18], [0, 1], Easing.out(Easing.quad));
          const a = random(`spa${i}`) * Math.PI * 2;
          return (
            <circle
              key={i}
              cx={MIX.x - 100 + Math.cos(a) * (60 + p * 160)}
              cy={MIX.y - 60 + Math.sin(a) * (40 + p * 120) - p * 40}
              r={3 + random(`spr${i}`) * 3}
              fill={C.amber}
              opacity={(1 - p) * (p > 0 ? 1 : 0)}
            />
          );
        })}
      </svg>

      <AbsoluteFill style={{ backgroundColor: "#FFF4D6", opacity: flash }} />
      <Caption from={116} to={end}>Your words, mixed. Your name, gone</Caption>
    </AbsoluteFill>
  );
};

