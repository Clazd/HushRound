/**
 * The demo's chapters. Each one draws the whole frame: Sara's phone on the
 * left, the projector (or the server, which nobody sees) on the right, and a
 * caption. Frame numbers are relative to the chapter.
 */
import { Check, Clock, Trash2 } from "lucide-react";
import { interpolate, useCurrentFrame } from "remotion";
import { FlagBanner, PrivacyCheckCard } from "@/components/ui";
import { LogoMark } from "@/components/Logo";
import {
  appear,
  ApprovedCard,
  Box,
  Caption,
  clamp,
  EMPTY_BOARD,
  Label,
  MiniProjector,
  Phone,
  PHONE,
  Projector,
  QrImage,
  SectionTitle,
  ServerPanel,
  STAGE,
  Tap,
  usePop,
  useProgress,
  VoteRow,
} from "./parts";
import { OTHERS, SARA_BULLETS, SARA_GENERIC, SARA_TYPED } from "./timeline";

export interface SceneProps {
  joinUrl: string;
  /** Course view: show the technique behind each step. */
  course: boolean;
}

const Labels = ({ right }: { right: string }) => (
  <>
    <Label x={PHONE.x + 8} y={54}>
      Sara&apos;s phone (student)
    </Label>
    <Label x={STAGE.x + 8} y={54}>
      {right}
    </Label>
  </>
);

function Stage({ children }: { children: React.ReactNode }) {
  return <Box at={STAGE}>{children}</Box>;
}

const EmptyBoard = () => <p className="text-xl text-fg-muted">{EMPTY_BOARD}</p>;

function StudentHome({ notice }: { notice?: string }) {
  return (
    <div className="space-y-6">
      <section>
        <SectionTitle>Questions from the class</SectionTitle>
        <p className="text-fg-muted">None to vote on right now.</p>
      </section>
      {notice ? (
        <p className="rounded-[var(--radius-input)] border-l-4 border-accent bg-surface p-4 text-fg">{notice}</p>
      ) : (
        <section>
          <p className="mb-2 font-heading text-xl font-semibold">Ask a question</p>
          <div className="h-36 rounded-[var(--radius-input)] border border-line-strong bg-raised p-4 text-fg-muted">Be specific: which part, and why?</div>
        </section>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 1. Join

export function Join({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const scanned = frame >= 70;
  const scanLine = interpolate(frame % 40, [0, 40], [0, 1]);
  const enter = useProgress(70, 12);
  const joinedShown = frame >= 110;
  return (
    <>
      <Labels right="The professor's projector" />
      {!scanned ? (
        <Phone joined={false}>
          <p className="mb-4 text-center text-fg-muted">Point the camera at the code</p>
          <div className="relative mx-auto grid size-[280px] place-items-center rounded-2xl border-4 border-accent">
            <QrImage url={joinUrl} size={220} />
            <span className="absolute inset-x-4 h-1 rounded bg-accent" style={{ top: 16 + scanLine * 240, opacity: 0.8 }} />
          </div>
        </Phone>
      ) : (
        <Phone>
          <div style={appear(enter)}>
            <StudentHome />
          </div>
        </Phone>
      )}
      <Stage>
        <Projector joinUrl={joinUrl} joined={joinedShown ? "~28 joined" : "Joining…"}>
          <EmptyBoard />
        </Projector>
      </Stage>
      <Caption n={1} title="Students scan the code" course={course ? "Unlinkability: no account, only a fresh random token per session" : undefined}>
        No account and no name. The phone only gets a random token for this session. The projector shows an approximate number of students, never who
        joined.
      </Caption>
    </>
  );
}

// ---------------------------------------------------------------- 2. Ask

export function Ask({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const typed = SARA_TYPED.slice(0, Math.floor(interpolate(frame, [15, 165], [0, SARA_TYPED.length], clamp)));
  const checking = frame >= 200;
  return (
    <>
      <Labels right="The professor's projector" />
      <Phone>
        <div className="space-y-6">
          <section>
            <SectionTitle>Questions from the class</SectionTitle>
            <p className="text-fg-muted">None to vote on right now.</p>
          </section>
          <section className="relative">
            <p className="mb-2 font-heading text-xl font-semibold">Ask a question</p>
            <div className="h-40 rounded-[var(--radius-input)] border border-accent bg-raised p-4 text-base text-fg">
              {typed}
              {frame < 175 && <span className="ml-0.5 inline-block h-5 w-0.5 translate-y-1 bg-accent" style={{ opacity: Math.floor(frame / 8) % 2 }} />}
            </div>
            <div className={`mt-4 flex min-h-12 items-center justify-center rounded-[var(--radius-button)] bg-accent font-heading font-bold text-on-accent ${checking ? "opacity-70" : ""}`}>
              {checking ? "Checking privacy…" : "Check privacy"}
            </div>
            <Tap x={160} y={232} at={195} />
            <p className="mt-3 text-xs text-fg-muted">Your words are reworded so your writing style stays private.</p>
          </section>
        </div>
      </Phone>
      <Stage>
        <Projector joinUrl={joinUrl} joined="~28 joined">
          <EmptyBoard />
        </Projector>
      </Stage>
      <Caption n={2} title="Sara asks a question" course={course ? "Metadata protection: hide who asked and when (anonymous communication)" : undefined}>
        She types it the way she talks. Nothing appears on the projector while she types or sends, so nobody can match her typing to a question.
      </Caption>
    </>
  );
}

// ---------------------------------------------------------------- 3. Reworded

export function Reword({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const shown = useProgress(10, 15);
  const generic = frame >= 170;
  const scroll = interpolate(frame, [70, 110], [0, 190], { ...clamp, easing: (t) => t * t * (3 - 2 * t) });
  return (
    <>
      <Labels right="The professor's projector" />
      <Phone scroll={scroll}>
        <div className="relative space-y-4" style={appear(shown)}>
          <p className="font-heading text-lg font-bold">Check your question</p>
          <PrivacyCheckCard original={SARA_TYPED} bullets={generic ? SARA_GENERIC : SARA_BULLETS} />
          {generic ? (
            <FlagBanner phrase="I was sick last week" reason="Replaced with a generic version" removed />
          ) : (
            <FlagBanner phrase="I was sick last week" reason="mentions your absence" onGeneric={() => undefined} onEdit={() => undefined} />
          )}
          <div className="grid grid-cols-2 gap-3">
            <span className="flex min-h-12 items-center justify-center rounded-[var(--radius-button)] bg-accent font-heading font-bold text-on-accent">Send to the pool</span>
            <span className="flex min-h-12 items-center justify-center rounded-[var(--radius-button)] border border-line-strong font-heading font-bold">Edit</span>
          </div>
          <Tap x={92} y={560} at={165} />
          <Tap x={80} y={520} at={268} />
        </div>
      </Phone>
      <Stage>
        <Projector joinUrl={joinUrl} joined="~28 joined">
          <EmptyBoard />
        </Projector>
      </Stage>
      <Caption n={3} title="The question is reworded" course={course ? "Anonymization: suppress identifiers, generalize quasi-identifiers, normalize style" : undefined}>
        It is rewritten in plain, standard English, so her writing style can&apos;t give her away. &ldquo;I was sick last week&rdquo; could point to her, so
        she picks the generic version. Only this version ever leaves her phone.
      </Caption>
    </>
  );
}

// ---------------------------------------------------------------- 4. Mixed

const MIX_CARDS = [
  { key: "sara", text: SARA_GENERIC[0], arrive: 6 },
  { key: "kanon", text: OTHERS.kanon, arrive: 60 },
  { key: "exam", text: OTHERS.exam, arrive: 95 },
  { key: "slides", text: OTHERS.slides, arrive: 125 },
] as const;

/** Slots in the pool, then the order after the shuffle. */
// Below the projector inset (top right), clear of the note at the bottom.
const SLOT = (i: number) => ({ x: 40 + (i % 2) * 440, y: 255 + Math.floor(i / 2) * 118 });
const SHUFFLED: Record<string, number> = { sara: 1, kanon: 0, exam: 2, slides: 3 };

export function Mix({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const shuffle = interpolate(frame, [185, 225], [0, 1], { ...clamp, easing: (t) => t * t * (3 - 2 * t) });
  const out = interpolate(frame, [250, 300], [0, 1], { ...clamp, easing: (t) => t * t * t });
  const secondsLeft = Math.max(0, Math.round(interpolate(frame, [0, 180], [60, 0], clamp)));
  const hersVisible = interpolate(frame, [190, 215], [1, 0], clamp);
  return (
    <>
      <Labels right="The server (nobody sees this)" />
      <Phone>
        <StudentHome notice="Sent. It goes to the class together with other questions, or on its own within about 2 minutes if few others are asking." />
      </Phone>
      <Stage>
        <ServerPanel title="Waiting pool">
          <p className="mt-3 inline-flex items-center gap-2 rounded-md bg-raised px-3 py-1 tabular text-lg">
            <Clock aria-hidden className="size-5 text-accent" /> Next batch in 0:{String(secondsLeft).padStart(2, "0")}
            <span className="text-sm text-fg-muted">(sped up)</span>
          </p>
          {MIX_CARDS.map((c, i) => {
            const arrive = interpolate(frame, [c.arrive, c.arrive + 18], [0, 1], { ...clamp, easing: (t) => 1 - (1 - t) ** 3 });
            const kept = c.key === "slides";
            const a = SLOT(i);
            const b = SLOT(SHUFFLED[c.key]);
            const x = a.x + (b.x - a.x) * shuffle;
            const y = a.y + (b.y - a.y) * shuffle - Math.sin(shuffle * Math.PI) * 40 * (i % 2 ? 1 : -1);
            const leave = kept ? 0 : out;
            const fromX = c.key === "sara" ? -500 : 900;
            return (
              <div
                key={c.key}
                className={`absolute w-[420px] rounded-[var(--radius-card)] border-2 bg-surface p-4 text-lg leading-snug ${
                  c.key === "sara" && hersVisible > 0.5 ? "border-accent" : "border-transparent"
                }`}
                style={{
                  left: x + (1 - arrive) * fromX + leave * 620,
                  top: y + 10,
                  opacity: arrive * (1 - leave) * (kept && frame > 230 ? 0.45 : 1),
                }}
              >
                {c.key === "sara" && (
                  <span className="mb-1 block text-xs font-semibold text-accent" style={{ opacity: hersVisible }}>
                    Sara&apos;s (only you know this)
                  </span>
                )}
                {c.text}
                {kept && frame > 230 && <span className="mt-1 block text-sm text-fg-muted">Kept for the next batch</span>}
              </div>
            );
          })}
          <p className="absolute bottom-6 left-6 text-lg text-fg-muted" style={appear(useProgress(255, 12))}>
            Sent to every phone together, in random order.
          </p>
          <MiniProjector joinUrl={joinUrl} note="Projector: still nothing" />
        </ServerPanel>
      </Stage>
      <Caption n={4} title="Questions are mixed" course={course ? "Pool mix: threshold b = 3, timed Δ = 60 s, keep-back p = 0.3, secret permutation π" : undefined}>
        Questions wait in a pool and go to the class in batches of at least 3, at most once a minute, in random order. Some wait for the next batch. Once
        they leave, nobody can tell which one is Sara&apos;s.
      </Caption>
    </>
  );
}

// ---------------------------------------------------------------- 5. Vote

const VOTE_LIST = [OTHERS.kanon, SARA_GENERIC[0], OTHERS.exam];

function VoteList({ choices, small = false }: { choices: ("a" | "d" | "s" | undefined)[]; small?: boolean }) {
  return (
    <div className={small ? "space-y-1.5" : "space-y-3"}>
      {VOTE_LIST.map((q, i) => (
        <article key={q} className={`rounded-[var(--radius-card)] bg-surface ${small ? "space-y-1.5 p-2" : "space-y-3 p-4"}`}>
          <p className={small ? "text-[10px] leading-tight" : "text-base leading-snug"}>{q}</p>
          <VoteRow chosen={choices[i]} small={small} />
        </article>
      ))}
    </div>
  );
}

/** What five classmates tap, and when (frames). */
const CLASSMATES: [number, "a" | "d" | "s"][][] = [
  [
    [40, "d"],
    [70, "a"],
    [100, "a"],
  ],
  [
    [55, "a"],
    [85, "a"],
    [120, "d"],
  ],
  [
    [65, "s"],
    [95, "a"],
    [135, "a"],
  ],
  [
    [50, "d"],
    [110, "a"],
    [140, "s"],
  ],
  [
    [80, "a"],
    [105, "a"],
    [150, "a"],
  ],
];

export function Vote({ joinUrl, course }: SceneProps) {
  const frame = useCurrentFrame();
  const left = Math.max(0, Math.round(interpolate(frame, [0, 300], [90, 60], clamp)));
  const sara: ("a" | "d" | "s" | undefined)[] = [frame >= 120 ? "d" : undefined, frame >= 60 ? "a" : undefined, frame >= 170 ? "a" : undefined];
  const list = useProgress(0, 12);
  return (
    <>
      <Labels right="The rest of the class" />
      <Phone>
        <div style={appear(list)}>
          <SectionTitle>Questions from the class</SectionTitle>
          <VoteList choices={sara} />
          <p className="mt-3 text-xs tabular text-fg-muted">1:{String(left - 60).padStart(2, "0")} left to vote</p>
          <p className="mt-1 text-xs text-fg-muted">If about half the voters agree, it goes on the big screen.</p>
        </div>
      </Phone>
      <Stage>
        <div className="flex h-full flex-col gap-4">
          <div className="grid grid-cols-5 gap-3">
            {CLASSMATES.map((taps, m) => (
              <div key={m} className="rounded-[26px] p-[6px]" style={{ background: "#050A1C", ...appear(interpolate(frame, [m * 5, m * 5 + 12], [0, 1], clamp)) }}>
                <div data-theme="night" className="h-[330px] overflow-hidden rounded-[20px] bg-bg p-2.5 text-fg">
                  <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold">
                    <LogoMark size={12} /> HamsRound
                  </p>
                  <VoteList small choices={taps.map(([at, v]) => (frame >= at ? v : undefined))} />
                </div>
              </div>
            ))}
          </div>
          <div className="relative flex-1">
            <MiniProjector joinUrl={joinUrl} note="Projector" status="The class is voting on questions now." />
            <div className="max-w-[560px] space-y-2 pt-6 text-lg text-fg-muted">
              <p className="font-heading text-2xl font-bold text-fg">The same list on every phone</p>
              <p>Sara votes like everyone else, on her own question too. The projector only says that voting is happening: no counts.</p>
            </div>
          </div>
        </div>
      </Stage>
      <Caption n={5} title="The class votes" course={course ? "No live counts: nothing to subtract (differencing) when one student taps" : undefined}>
        Everyone sees the same list and taps Agree, Disagree or Skip, one vote per phone. Votes are stored apart from the questions, and no number moves
        when someone taps.
      </Caption>
    </>
  );
}

// ---------------------------------------------------------------- 6. Decision

const DECISIONS = [
  { text: OTHERS.kanon, share: 0.41, pass: false },
  { text: SARA_GENERIC[0], share: 0.72, pass: true },
  { text: OTHERS.exam, share: 0.58, pass: true },
];

export function Decide({ course }: SceneProps) {
  const frame = useCurrentFrame();
  return (
    <>
      <Labels right="The server (nobody sees this)" />
      <Phone>
        <SectionTitle>Questions from the class</SectionTitle>
        <p className="text-fg-muted">Voting on these has closed.</p>
        <p className="mt-6 text-sm text-fg-muted">The result is one yes or no per question. Nobody ever sees the vote counts.</p>
      </Phone>
      <Stage>
        <ServerPanel title="One decision per question">
          <div className="mt-8 space-y-6">
            {DECISIONS.map((d, i) => {
              const start = 15 + i * 45;
              const grow = interpolate(frame, [start, start + 25], [0, d.share], { ...clamp, easing: (t) => 1 - (1 - t) ** 3 });
              const wobble = frame > start + 25 && frame < start + 55 ? Math.sin((frame - start) * 1.7) * 0.06 * (1 - (frame - start - 25) / 30) : 0;
              const done = frame >= start + 58;
              const gone = !d.pass ? interpolate(frame, [start + 75, start + 100], [1, 0.25], clamp) : 1;
              return (
                <div key={d.text} style={{ opacity: gone }}>
                  <p className="mb-2 text-lg">{d.text}</p>
                  <div className="flex items-center gap-4">
                    <div className="relative h-7 flex-1 overflow-hidden rounded-md bg-raised">
                      <div className="absolute inset-y-0 left-0 rounded-md bg-star/70" style={{ width: `${Math.max(0, grow + wobble) * 100}%` }} />
                      <div className="absolute inset-y-[-4px] left-1/2 w-1 bg-accent" />
                    </div>
                    <span className={`inline-flex w-[230px] items-center gap-2 font-semibold ${done ? "" : "opacity-0"} ${d.pass ? "text-tag-praise" : "text-tag-concern"}`}>
                      {d.pass ? <Check aria-hidden className="size-5" /> : <Trash2 aria-hidden className="size-5" />}
                      {d.pass ? "Goes on the screen" : "Deleted, unseen"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-6 flex items-center gap-3 text-base text-fg-muted">
            <span className="inline-block h-4 w-1 bg-accent" /> about half the voters agree (and at least 5 voted). A little random noise is added, so no
            single vote decides.
          </p>
        </ServerPanel>
      </Stage>
      <Caption n={6} title="One noisy yes or no" course={course ? "Differential privacy: Sparse Vector Technique with Laplace noise, ε = 1 per approval" : undefined}>
        When the vote ends, the server decides once per question whether enough voters agree. Random noise means the result never reveals one
        person&apos;s vote. Rejected questions and all votes are deleted.
      </Caption>
    </>
  );
}

// ---------------------------------------------------------------- 7. On the screen

export function Screen({ joinUrl, course }: SceneProps) {
  const first = usePop(20);
  const second = usePop(60);
  const phone = useProgress(90, 15);
  return (
    <>
      <Labels right="The professor's projector" />
      <Phone>
        <SectionTitle>Questions from the class</SectionTitle>
        <p className="text-fg-muted">None to vote on right now.</p>
        <div className="mt-6" style={appear(phone)}>
          <SectionTitle icon="screen">On the big screen</SectionTitle>
          <div className="space-y-3">
            <article className="rounded-[var(--radius-card)] bg-surface p-4">
              <p>{OTHERS.exam}</p>
              <p className="mt-1 text-xs text-fg-muted">~55% agree</p>
            </article>
            <article className="rounded-[var(--radius-card)] bg-surface p-4">
              {SARA_GENERIC.map((b) => (
                <p key={b}>{b}</p>
              ))}
              <p className="mt-1 text-xs text-fg-muted">~70% agree</p>
            </article>
          </div>
        </div>
      </Phone>
      <Stage>
        <Projector joinUrl={joinUrl} joined="~28 joined">
          <div className="space-y-3">
            <ApprovedCard bullets={[OTHERS.exam]} percent="~55%" style={appear(second, 24)} />
            <ApprovedCard bullets={SARA_GENERIC} percent="~70%" style={appear(first, 24)} />
          </div>
        </Projector>
      </Stage>
      <Caption n={7} title="Only approved questions reach the professor" course={course ? "Laplace noise on \"~N% agree\" (ε = 0.3) · session budget 1 + 3 × 1.3 = 4.9 ≤ 5" : undefined}>
        The professor sees what the class wants explained, with an approximate share of agreement. Not who asked, not how anyone voted.
      </Caption>
    </>
  );
}

// ---------------------------------------------------------------- end

export function End() {
  const logo = usePop(0);
  const text = useProgress(15, 18);
  const sub = useProgress(35, 18);
  return (
    <div data-theme="night" className="absolute inset-0 flex flex-col items-center justify-center gap-8 bg-bg text-center text-fg">
      <div style={{ transform: `scale(${0.7 + 0.3 * logo})`, opacity: logo }}>
        <LogoMark size={180} />
      </div>
      <p className="font-heading text-7xl font-extrabold leading-tight" style={appear(text, 20)}>
        Ask it straight. Stay unseen.
      </p>
      <p className="max-w-3xl text-3xl text-fg-muted" style={appear(sub, 20)}>
        Nobody can tell who asked, not even the professor.
      </p>
    </div>
  );
}
