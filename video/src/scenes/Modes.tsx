import React from "react";
import { AbsoluteFill, Easing, interpolate, random, useCurrentFrame } from "remotion";
import { Backdrop, Dive } from "../common";
import { at } from "../logo";
import { LogoMark } from "../mark";
import { C, FONT, SCENES } from "../theme";
import { CardBack, CommentCard, HEADS, Hall, Person, Phone, TitleChip, headAt, starPath } from "../world";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const pop = (f: number, start: number) => interpolate(f, [start, start + 14], [0, 1], { ...clamp, easing: Easing.out(Easing.back(2.2)) });

/* ============================================================== Live questions */

const QUESTIONS = [
  { text: "Is this on the exam?", x: 470, y: 520, votes: 0.3 },
  { text: "Can you redo example 3?", x: 960, y: 470, votes: 0.82 },
  { text: "Can we have a break?", x: 1450, y: 520, votes: 0.18 },
];
const SCREEN = { x: 780, y: 80, w: 720, h: 330 };

/**
 * 6a. In the hall: questions pop up over the heads, votes fly up into them,
 * and only the one the class agrees with flies onto the screen.
 * Voice: "students ask" (22), "and vote" (56), "only what the class agrees on reaches the screen" (86–149).
 */
export const LiveQuestions: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.live;
  const win = at(f, [104, 134], [0, 1], Easing.inOut(Easing.cubic));
  const landed = at(f, [132, 146], [0, 1]);
  return (
    <AbsoluteFill>
      <Backdrop />
      <Dive cx={960} cy={540} total={end} inFrames={16} outFrames={16}>
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          <Hall camZ={0} front={false} bob={f / 9} />
        </svg>
        {/* The class's screen at the front. */}
        <div
          style={{
            position: "absolute",
            left: SCREEN.x,
            top: SCREEN.y,
            width: SCREEN.w,
            height: SCREEN.h,
            borderRadius: 16,
            background: "#F7F8FC",
            boxShadow: `0 0 ${80 * landed}px rgba(245,181,68,${0.55 * landed}), 0 30px 80px rgba(0,0,0,0.45)`,
            fontFamily: FONT,
            color: C.navy,
            padding: "26px 32px",
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 34, fontWeight: 800 }}>
            <LogoMark size={40} /> Approved by the class
          </div>
          <div style={{ marginTop: 22, fontSize: 24, color: "#4A5578", opacity: 1 - landed }}>Questions the class agrees with appear here.</div>
        </div>
        {/* Votes: dots fly up from heads into the questions. */}
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
          {Array.from({ length: 46 }, (_, i) => {
            const h = headAt(Math.floor(random(`vh${i}`) * HEADS.length));
            const r = random(`vq${i}`);
            const q = r < 0.62 ? 1 : r < 0.84 ? 0 : 2;
            const t0 = 52 + random(`vt${i}`) * 40;
            const p = at(f, [t0, t0 + 16], [0, 1], Easing.in(Easing.quad));
            const tx = QUESTIONS[q].x;
            const ty = QUESTIONS[q].y + 50;
            return (
              <circle
                key={i}
                cx={h.x + (tx - h.x) * p}
                cy={h.y + (ty - h.y) * p - Math.sin(p * Math.PI) * 80}
                r={7}
                fill={C.amber}
                opacity={p > 0 && p < 1 ? 1 : 0}
              />
            );
          })}
        </svg>
        {/* The questions. */}
        {QUESTIONS.map((q, i) => {
          const isWin = i === 1;
          const appear = pop(f, 20 + i * 8);
          const lose = isWin ? 0 : at(f, [100 + i * 4, 114 + i * 4], [0, 1], Easing.in(Easing.back(2)));
          const v = at(f, [56, 98], [0, q.votes]);
          const x = isWin ? q.x + (SCREEN.x + SCREEN.w / 2 - q.x) * win : q.x;
          const y = isWin ? q.y + (SCREEN.y + 205 - q.y) * win : q.y;
          const scale = appear * (1 - lose) * (isWin ? 1 + 0.25 * win : 1);
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: x - 210,
                top: y - 60,
                width: 420,
                transformOrigin: "50% 100%",
                transform: `scale(${scale})`,
                opacity: Math.min(1, appear * 2) * (1 - lose),
                fontFamily: FONT,
              }}
            >
              <div style={{ background: "#FFFFFF", color: C.navy, borderRadius: 16, padding: "16px 20px", boxShadow: "0 18px 40px rgba(0,0,0,0.4)" }}>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{q.text}</div>
                <div style={{ marginTop: 12, height: 10, borderRadius: 10, background: "#D5DBEA", overflow: "hidden" }}>
                  <div style={{ width: `${v * 100}%`, height: "100%", background: C.amber }} />
                </div>
                <div style={{ marginTop: 6, fontSize: 20, color: "#4A5578", fontWeight: 700, opacity: isWin ? landed : 0 }}>~80% agree</div>
              </div>
            </div>
          );
        })}
        <TitleChip frame={f} when="During class" title="Live questions" end={end} />
      </Dive>
    </AbsoluteFill>
  );
};

/* ============================================================== After class */

const COMMENTS = [
  { text: "Example 3 lost me", tag: "Confusion" },
  { text: "Loved the live demo!", tag: "Praise" },
  { text: "Slower on proofs, please", tag: "Suggestion" },
  { text: "Is this on the exam?", tag: "Question" },
  { text: "The diagrams really helped", tag: "Praise" },
  { text: "Slide 12 went too fast", tag: "Concern" },
];
const WALL = { x: 650, y: 70, w: 1200, h: 430 };
const slot = (i: number) => ({ x: WALL.x + 30 + (i % 3) * 385, y: WALL.y + 80 + Math.floor(i / 3) * 170 });
const DECK = { x: 810, y: 560 };

/**
 * 6b. Everyone taps "I'm done"; face-down cards fly into one deck, it shuffles,
 * and every card turns over on the screen at once. A magnifier looks for
 * who wrote what, and finds nothing.
 * Voice: "every comment appears at the same moment" (35–87, "same moment" ≈ 79), "no guessing games" (112–128).
 */
export const AfterClass: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.after;
  const reveal = at(f, [76, 92], [0, 1], Easing.inOut(Easing.cubic));
  const glass = at(f, [104, 140], [0, 1], Easing.inOut(Easing.cubic));
  return (
    <AbsoluteFill>
      <Backdrop />
      <Dive cx={960} cy={540} total={end} inFrames={16} outFrames={16}>
        {/* The screen. */}
        <div
          style={{
            position: "absolute",
            left: WALL.x,
            top: WALL.y,
            width: WALL.w,
            height: WALL.h,
            borderRadius: 18,
            background: "#F7F8FC",
            fontFamily: FONT,
            color: C.navy,
            padding: "22px 30px",
            boxSizing: "border-box",
            boxShadow: `0 0 ${90 * at(f, [88, 94, 130], [0, 1, 0.3])}px rgba(245,181,68,0.5), 0 30px 80px rgba(0,0,0,0.45)`,
          }}
        >
          <div style={{ fontSize: 30, fontWeight: 800 }}>What should I explain again?</div>
        </div>
        {/* Phones along the bottom: everyone taps the same button. */}
        {Array.from({ length: 6 }, (_, i) => {
          const tap = at(f, [8 + i * 6, 12 + i * 6, 20 + i * 6], [0, 1, 0]);
          return (
            <Phone key={i} x={110 + i * 290} y={760 + (i % 2) * 20} width={170} rotZ={(i - 2.5) * 3} glow={tap} opacity={1 - at(f, [96, 110], [0, 1])}>
              <div style={{ padding: "60px 26px", display: "flex", flexDirection: "column", gap: 24 }}>
                <div style={{ fontSize: 28, fontWeight: 700 }}>Your comment is in the mix</div>
                <div style={{ height: 70, borderRadius: 12, background: C.amber, color: C.navy, display: "grid", placeItems: "center", fontSize: 28, fontWeight: 800, scale: String(1 - tap * 0.08) }}>
                  I&apos;m done
                </div>
              </div>
            </Phone>
          );
        })}
        {/* The cards: phone → deck (shuffle) → all on the screen at once. */}
        {COMMENTS.map((c, i) => {
          const t0 = 12 + i * 6;
          const toDeck = at(f, [t0, t0 + 18], [0, 1], Easing.inOut(Easing.cubic));
          const px = 110 + i * 290 + 20;
          const py = 790;
          // Shuffle: cards slide out of the deck and back in, crossing each other.
          const sh = at(f, [48, 76], [0, 1]);
          const shuffleX = Math.sin(sh * Math.PI * 3 + i * 1.7) * 150 * Math.sin(sh * Math.PI);
          const shuffleR = Math.sin(sh * Math.PI * 3 + i) * 10 * Math.sin(sh * Math.PI);
          const dx = DECK.x + shuffleX - i * 2;
          const dy = DECK.y - i * 3;
          const s = slot(i);
          const x = px + (dx - px) * toDeck + (s.x - dx) * reveal;
          const y = py + (dy - py) * toDeck - Math.sin(toDeck * Math.PI) * 140 + (s.y - dy) * reveal - Math.sin(reveal * Math.PI) * 60;
          const flipped = reveal > 0.5;
          const sx = Math.abs(Math.cos(reveal * Math.PI));
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: x,
                top: y,
                transformOrigin: "50% 50%",
                transform: `scale(${(0.82 + 0.18 * reveal) * (toDeck > 0 ? 1 : 0)}) scaleX(${sx}) rotate(${shuffleR * (1 - reveal)}deg)`,
                zIndex: Math.round(10 + (Math.sin(sh * Math.PI * 3 + i * 1.7) > 0 ? i : -i)),
              }}
            >
              {flipped ? <CommentCard text={c.text} tag={c.tag} width={360} /> : <CardBack width={360} />}
            </div>
          );
        })}
        {/* No guessing games: a magnifier searches for who wrote what. Nothing. */}
        <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, zIndex: 100, opacity: at(f, [104, 112, 136, 146], [0, 1, 1, 0]) }}>
          <g transform={`translate(${720 + glass * 960} ${300 + Math.sin(glass * Math.PI * 2) * 60})`}>
            <circle r={70} fill="rgba(255,255,255,0.12)" stroke={C.navy} strokeWidth={12} />
            <circle r={70} fill="none" stroke={C.amber} strokeWidth={5} />
            <line x1={50} y1={50} x2={120} y2={120} stroke={C.amber} strokeWidth={18} strokeLinecap="round" />
            <text x={0} y={22} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={64} fill={C.navy} opacity={at(f, [120, 128], [0, 1])}>
              ?
            </text>
          </g>
        </svg>
        <TitleChip frame={f} when="End of a lecture" title="After class" end={end} />
      </Dive>
    </AbsoluteFill>
  );
};

/* ============================================================== Presentations */

const PRESENTER = { x: 960, y: 300 };
const ENVELOPE = { x: 960, y: 560 };

/**
 * 6c. A presenter on stage. Stars rise from the audience into an envelope;
 * it seals, flies to the presenter's phone, and opens only there.
 * Voice: "the class rates each talk" (45–76), "only the presenter sees the feedback" (97–141).
 */
export const Presentations: React.FC = () => {
  const f = useCurrentFrame();
  const end = SCENES.present;
  const seal = at(f, [88, 98], [0, 1]);
  const send = at(f, [100, 124], [0, 1], Easing.inOut(Easing.cubic));
  const push = at(f, [100, 140], [1, 1.45], Easing.inOut(Easing.cubic));
  const report = at(f, [122, 134], [0, 1], Easing.out(Easing.back(1.6)));
  const ex = ENVELOPE.x + (PRESENTER.x + 120 - ENVELOPE.x) * send;
  const ey = ENVELOPE.y + (PRESENTER.y - 40 - ENVELOPE.y) * send - Math.sin(send * Math.PI) * 120;
  return (
    <AbsoluteFill>
      <Backdrop />
      <Dive cx={960} cy={540} total={end} inFrames={16} outFrames={16}>
        <AbsoluteFill style={{ transformOrigin: `${PRESENTER.x}px ${PRESENTER.y}px`, scale: String(push) }}>
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            <defs>
              <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#FFF4D6" stopOpacity={0.5} />
                <stop offset="1" stopColor="#FFF4D6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Hall camZ={0} front={false} bob={f / 9} />
            {/* The stage and the spotlight. */}
            <polygon points={`${PRESENTER.x - 40},-20 ${PRESENTER.x + 40},-20 ${PRESENTER.x + 210},${PRESENTER.y + 150} ${PRESENTER.x - 210},${PRESENTER.y + 150}`} fill="url(#cone)" opacity={at(f, [0, 20], [0.4, 1])} />
            <ellipse cx={PRESENTER.x} cy={PRESENTER.y + 140} rx={220} ry={34} fill="#FFF4D6" opacity={0.18} />
            {/* Sara, presenting. */}
            <Person x={PRESENTER.x} y={PRESENTER.y - 78} r={44} look={{ skin: "#E0AC8A", hair: "#2B1D16", shirt: "#2F6B5E", scarf: "#7A5BA6", style: "hijab" }} turn={1} body={4.4} />
            {/* Ratings rise from the audience. */}
            {Array.from({ length: 16 }, (_, i) => {
              const h = headAt(Math.floor(random(`sh${i}`) * HEADS.length));
              const t0 = 42 + random(`st${i}`) * 34;
              const p = at(f, [t0, t0 + 20], [0, 1], Easing.inOut(Easing.cubic));
              const x = h.x + (ENVELOPE.x - h.x) * p;
              const y = h.y + (ENVELOPE.y - h.y) * p - Math.sin(p * Math.PI) * 110;
              return <path key={i} d={starPath(x, y, 16 * (1 - p * 0.5))} fill={C.amber} opacity={p > 0 && p < 1 ? 1 : 0} />;
            })}
          </svg>
          {/* The envelope: fills with stars, seals with a lock, and goes to the presenter only. */}
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            <g transform={`translate(${ex} ${ey}) scale(${pop(f, 40) * (1 - 0.45 * send)})`} opacity={1 - at(f, [124, 130], [0, 1])}>
              <rect x={-110} y={-70} width={220} height={140} rx={14} fill={C.white} />
              <path d={`M-110 -70 L0 ${-70 + 80 * (2 * seal - 1)} L110 -70`} fill={seal > 0.5 ? "#E8ECF7" : "none"} stroke="#B9C2DB" strokeWidth={4} strokeLinejoin="round" />
              <g opacity={seal} transform={`scale(${0.6 + 0.4 * seal})`}>
                <circle cx={0} cy={18} r={34} fill={C.amber} />
                <rect x={-14} y={14} width={28} height={22} rx={4} fill={C.navy} />
                <path d="M-9 14 v-8 a9 9 0 0 1 18 0 v8" fill="none" stroke={C.navy} strokeWidth={5} />
              </g>
            </g>
          </svg>
          {/* The presenter's phone opens the report. */}
          <Phone x={PRESENTER.x + 70} y={PRESENTER.y - 210} width={170} opacity={at(f, [104, 116], [0, 1])} glow={at(f, [124, 130, 150], [0, 1, 0.3])} rotZ={6}>
            <div style={{ padding: "54px 26px", display: "flex", flexDirection: "column", gap: 14, transform: `scale(${report})`, transformOrigin: "50% 0" }}>
              <div style={{ fontSize: 22, color: C.muted }}>Feedback for Sara</div>
              <div style={{ fontSize: 26, fontWeight: 700 }}>Overall rating</div>
              <div style={{ fontSize: 86, fontWeight: 800, color: C.amber, lineHeight: 1 }}>~4.3</div>
              <div style={{ fontSize: 22, color: C.muted }}>out of 5 · 24 ratings</div>
              <div style={{ marginTop: 10, padding: 14, borderRadius: 12, background: "#16213F", fontSize: 20, lineHeight: 1.35 }}>Clear slides, great pace</div>
              <div style={{ padding: 14, borderRadius: 12, background: "#16213F", fontSize: 20, lineHeight: 1.35 }}>Loved the demo at the end</div>
            </div>
          </Phone>
          {/* Everyone else: locked out. */}
          <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
            {[160, 420, 520, 640, 760].map((hi, k) => {
              const h = headAt(hi % HEADS.length);
              const p = pop(f, 112 + k * 3) * (1 - at(f, [146, 156], [0, 1]));
              return (
                <g key={k} transform={`translate(${h.x} ${h.y - h.r - 30}) scale(${p})`}>
                  <circle r={22} fill={C.surface} stroke={C.line} strokeWidth={3} />
                  <rect x={-9} y={-2} width={18} height={14} rx={3} fill={C.muted} />
                  <path d="M-6 -2 v-5 a6 6 0 0 1 12 0 v5" fill="none" stroke={C.muted} strokeWidth={3.5} />
                </g>
              );
            })}
          </svg>
        </AbsoluteFill>
        <TitleChip frame={f} when="Presentation day" title="Presentations" end={end} />
      </Dive>
    </AbsoluteFill>
  );
};
