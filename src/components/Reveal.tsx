"use client";

/**
 * H4 reveal (§10.7), about 6 s, skippable:
 *   0–1 s countdown · 1–2 s face-down cards drop into a pile · 2–3.5 s the
 *   pile visibly shuffles · 3.5–4.5 s cards flip and fly out · 4.5–6 s the
 *   sky cross-fades to the weather.
 * With prefers-reduced-motion: fades only, no particles or shuffle.
 * It animates the whole batch at once; it never animates one submission.
 */
import { AnimatePresence, motion } from "framer-motion";
import { SkipForward } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotionPref } from "@/lib/client/hooks";
import { SecondaryButton, type WeatherName, WeatherBackdrop } from "./ui";

export const REVEAL_MS = 6000;
const EASE = [0.2, 0.8, 0.2, 1] as const;

type Stage = "count" | "drop" | "shuffle" | "fly" | "sky";

export function Reveal({ cards, weather, onDone }: { cards: number; weather: WeatherName; onDone: () => void }) {
  const reduced = useReducedMotionPref();
  const [stage, setStage] = useState<Stage>("count");
  const [count, setCount] = useState(3);
  const n = Math.max(1, Math.min(cards, 12));
  // Parents re-render often (ticking clocks); keep the timeline independent of that.
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const t: ReturnType<typeof setTimeout>[] = [];
    if (reduced) {
      t.push(setTimeout(() => setStage("sky"), 400));
      t.push(setTimeout(() => done.current(), 2000));
    } else {
      t.push(setTimeout(() => setCount(2), 333));
      t.push(setTimeout(() => setCount(1), 666));
      t.push(setTimeout(() => setStage("drop"), 1000));
      t.push(setTimeout(() => setStage("shuffle"), 2000));
      t.push(setTimeout(() => setStage("fly"), 3500));
      t.push(setTimeout(() => setStage("sky"), 4500));
      t.push(setTimeout(() => done.current(), REVEAL_MS));
    }
    return () => t.forEach(clearTimeout);
  }, [reduced]);

  // Shuffle offsets: each card visits a few random spots in the pile.
  const jitter = useMemo(
    () =>
      Array.from({ length: n }, () =>
        Array.from({ length: 4 }, () => ({ x: (Math.random() - 0.5) * 360, y: (Math.random() - 0.5) * 120, r: (Math.random() - 0.5) * 30 })),
      ),
    [n],
  );

  const cols = Math.min(n, 4);
  const target = (i: number) => {
    const row = Math.floor(i / cols);
    const col = i % cols;
    return { x: (col - (cols - 1) / 2) * 260, y: (row - (Math.ceil(n / cols) - 1) / 2) * 170 };
  };

  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-bg" data-testid="reveal" data-stage={stage}>
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: stage === "sky" ? 1 : 0 }}
        transition={{ duration: reduced ? 0.8 : 1.2, ease: EASE }}
      >
        <WeatherBackdrop weather={weather} />
      </motion.div>

      <div className="absolute inset-0 grid place-items-center">
        <AnimatePresence>
          {stage === "count" && !reduced && (
            <motion.span
              key={count}
              className="font-heading text-[160px] font-bold tabular"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.4 }}
              transition={{ duration: 0.25, ease: EASE }}
            >
              {count}
            </motion.span>
          )}
        </AnimatePresence>

        {!reduced && (stage === "drop" || stage === "shuffle" || stage === "fly") && (
          <div className="relative h-0 w-0">
            {Array.from({ length: n }, (_, i) => {
              const flip = stage === "fly";
              const t = target(i);
              return (
                <motion.div
                  key={i}
                  className="absolute -left-[110px] -top-[70px] h-[140px] w-[220px] rounded-2xl border border-line-strong shadow-xl"
                  style={{ transformStyle: "preserve-3d" }}
                  initial={{ y: -900, rotate: (i % 5) * 4 - 8, opacity: 0 }}
                  animate={
                    stage === "drop"
                      ? { y: i * -2, x: 0, rotate: (i % 5) * 3 - 6, opacity: 1, rotateY: 0 }
                      : stage === "shuffle"
                        ? {
                            x: [0, ...jitter[i].map((j) => j.x), 0],
                            y: [0, ...jitter[i].map((j) => j.y), i * -2],
                            rotate: [0, ...jitter[i].map((j) => j.r), 0],
                            opacity: 1,
                          }
                        : { x: t.x, y: t.y, rotate: 0, rotateY: flip ? 180 : 0, opacity: 1 }
                  }
                  transition={
                    stage === "drop"
                      ? { duration: 0.6, delay: i * 0.03, ease: EASE }
                      : stage === "shuffle"
                        ? { duration: 1.4, ease: "easeInOut" }
                        : { duration: 0.8, delay: i * 0.02, ease: EASE }
                  }
                >
                  <div className="absolute inset-0 grid place-items-center rounded-2xl bg-raised" style={{ backfaceVisibility: "hidden" }}>
                    <span aria-hidden className="text-4xl">✦</span>
                  </div>
                  <div
                    className="absolute inset-0 rounded-2xl bg-surface p-4"
                    style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
                  >
                    <div className="mb-2 h-3 w-3/4 rounded bg-line" />
                    <div className="mb-2 h-3 w-full rounded bg-line" />
                    <div className="h-3 w-2/3 rounded bg-line" />
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      <p className="absolute bottom-10 left-0 right-0 text-center text-3xl text-fg-muted">
        {stage === "shuffle" ? "Shuffling everyone's comments together…" : stage === "sky" ? "Here's the class sky." : " "}
      </p>

      <div className="absolute right-6 top-6">
        <SecondaryButton onClick={() => done.current()} data-testid="skip-reveal" className="bg-surface">
          <SkipForward aria-hidden className="size-5" /> Skip
        </SecondaryButton>
      </div>
    </div>
  );
}
