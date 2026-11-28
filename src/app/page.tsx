"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { EyeOff, Megaphone, MessageCircleQuestion, ThumbsUp, type LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { PrimaryButton, ThemeRoot } from "@/components/ui";

/** How a question travels, in the order it happens during a lecture. */
const STEPS: { title: string; text: string; icon: LucideIcon }[] = [
  { title: "Ask", text: "A student scans the code and types a question. No account, no name.", icon: MessageCircleQuestion },
  { title: "Reworded", text: "The question is rewritten in plain words, so writing style doesn't give the author away.", icon: EyeOff },
  { title: "The class votes", text: "Questions reach the class in batches, never one at a time. Everyone votes the same way.", icon: ThumbsUp },
  { title: "On your screen", text: "Only questions most voters agree with reach your screen. The rest are deleted unseen.", icon: Megaphone },
];

/** H1 Home. "Start a session" → Setup → QR: two taps. */
export default function Home() {
  const router = useRouter();
  return (
    <ThemeRoot theme="day">
      <section data-theme="night" className="bg-bg text-fg">
        <div className="mx-auto max-w-6xl px-6 pb-16 pt-6 md:pb-24">
          <nav className="flex items-center justify-between gap-4">
            {/* The name only: the mark itself is the big one below. */}
            <span className="font-heading text-2xl font-extrabold tracking-tight" data-testid="brand">
              HushRound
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
        <h2 id="steps" className="font-heading text-2xl font-bold md:text-3xl">
          How a question reaches you
        </h2>
        <ol aria-labelledby="steps" className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex h-full gap-4 rounded-[var(--radius-card)] border-2 border-line bg-surface p-5 md:p-6" data-testid="step">
              <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0B1430] text-accent">
                <s.icon className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-fg-muted">Step {i + 1}</span>
                <span className="block font-heading text-xl font-bold">{s.title}</span>
                <span className="mt-1 block leading-snug text-fg-muted">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
      </main>
    </ThemeRoot>
  );
}
