"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { EyeOff, Megaphone, MessageCircleQuestion, ThumbsUp, type LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { PrimaryButton, ThemeRoot } from "@/components/ui";
import { chapterAt, TIMELINE } from "@/demo/timeline";

/** The demo is loaded only in the browser, after the page itself. */
const DemoPlayer = dynamic(() => import("@/demo/DemoPlayer"), {
  ssr: false,
  loading: () => <div className="aspect-video w-full rounded-[var(--radius-card)] border-2 border-line bg-surface" />,
});

/** How a question travels, in the order it happens during a lecture. */
const STEPS: { title: string; text: string; icon: LucideIcon }[] = [
  { title: "Ask", text: "A student scans the code and types a question. No account, no name.", icon: MessageCircleQuestion },
  { title: "Reworded", text: "The question is rewritten in plain words, so writing style doesn't give the author away.", icon: EyeOff },
  { title: "The class votes", text: "When the professor starts a vote, the waiting questions reach the class together, never one alone. Everyone votes the same way.", icon: ThumbsUp },
  { title: "On your screen", text: "Only questions most voters agree with reach your screen. The rest are deleted unseen.", icon: Megaphone },
];

/** H1 Home. "Start a session" → Setup → QR: two taps. */
export default function Home() {
  const router = useRouter();
  const seek = useRef<((frame: number) => void) | null>(null);
  const [activeStep, setActiveStep] = useState<number | null>(null);
  const onFrame = useCallback((f: number) => setActiveStep(chapterAt(f).step), []);
  return (
    <ThemeRoot theme="day">
      <section data-theme="night" className="bg-bg text-fg">
        <div className="mx-auto max-w-6xl px-6 pb-16 pt-6 md:pb-24">
          <nav className="flex items-center justify-between gap-4">
            {/* The name only: the mark itself is the big one below. */}
            <span className="font-heading text-2xl font-extrabold tracking-tight" data-testid="brand">
              HamsRound
            </span>
            <Link
              href="/join"
              className="inline-flex min-h-11 items-center rounded-[var(--radius-button)] border border-line-strong px-4 font-bold hover:bg-raised"
            >
              I have a code
            </Link>
          </nav>

          <div className="mt-10 grid items-center gap-8 md:mt-14 md:grid-cols-[1fr_auto] md:gap-16">
            <LogoMark animated className="size-32 md:order-last md:size-[300px]" />
            <div className="max-w-2xl">
              <h1 className="font-heading text-5xl font-extrabold leading-[1.02] md:text-7xl">
                Ask it straight
                <br />
                Stay unseen
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg-muted md:text-xl">
                Students ask the questions they&apos;d never raise a hand for. The class decides which ones reach you, and nobody can
                tell who asked, not even you.
              </p>
              <PrimaryButton size="lg" className="mt-9" onClick={() => router.push("/new")} data-testid="start-round">
                Start a session
              </PrimaryButton>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-6 py-14 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="steps" className="font-heading text-2xl font-bold md:text-3xl">
            How a question reaches you
          </h2>
          <Link href="/how" className="font-semibold underline underline-offset-4 hover:text-accent-text">
            Full-screen demo
          </Link>
        </div>
        <p className="mt-2 text-fg-muted">The student&apos;s phone and the professor&apos;s screen, side by side. Tap a step to jump to it.</p>
        <DemoPlayer
          className="mt-6"
          buttons="none"
          seekRef={seek}
          onFrame={onFrame}
        />
        <ol aria-labelledby="steps" className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <button
                type="button"
                onClick={() => seek.current?.(TIMELINE.find((c) => c.step === i)!.from)}
                aria-current={activeStep === i ? "step" : undefined}
                className={`flex h-full w-full gap-4 rounded-[var(--radius-card)] border-2 bg-surface p-5 text-left md:p-6 ${
                  activeStep === i ? "border-accent" : "border-line hover:border-line-strong"
                }`}
                data-testid="step"
              >
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0B1430] text-accent">
                  <s.icon className="size-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-fg-muted">Step {i + 1}</span>
                  <span className="block font-heading text-xl font-bold">{s.title}</span>
                  <span className="mt-1 block leading-snug text-fg-muted">{s.text}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </main>
    </ThemeRoot>
  );
}
