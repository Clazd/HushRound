"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Lock, Presentation, Radio, Timer, type LucideIcon } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { PrimaryButton, ThemeRoot } from "@/components/ui";

/** The four modes, in the order they happen across a course. */
const MODES: { key: string; when: string; title: string; text: string; icon: LucideIcon }[] = [
  { key: "live", when: "During class", title: "Live questions", text: "Students ask and vote. Only questions the class agrees with reach your screen.", icon: Radio },
  { key: "timed", when: "End of a lecture", title: "After class", text: "A few minutes to write. Every comment appears at the same moment.", icon: Timer },
  { key: "presentations", when: "Presentation day", title: "Presentations", text: "The class rates each presenter. Only the presenter sees the result.", icon: Presentation },
  { key: "sealed", when: "Last week of term", title: "End of term", text: "Course feedback that stays locked until grades are out.", icon: Lock },
];

/** H1 Home. "Start a round" → Setup → QR: two taps. */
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
                Say it straight
                <br />
                Stay unseen
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg-muted md:text-xl">
                Students scan a code and tell you what they really think. Nobody can tell who said what, not even you.
              </p>
              <PrimaryButton size="lg" className="mt-9" onClick={() => router.push("/new")} data-testid="start-round">
                Start a round
              </PrimaryButton>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-6 py-14 md:py-20">
        <h2 id="modes" className="font-heading text-2xl font-bold md:text-3xl">
          When do you want feedback?
        </h2>
        <p className="mt-2 text-fg-muted">Pick one to set it up.</p>
        <ul aria-labelledby="modes" className="mt-8 grid gap-4 md:grid-cols-2">
          {MODES.map((m) => (
            <li key={m.key}>
              <Link
                href={m.key === "timed" ? "/new" : `/new?mode=${m.key}`}
                data-testid={`mode-${m.key}`}
                className="group flex h-full items-center gap-4 rounded-[var(--radius-card)] border-2 border-line bg-surface p-5 transition-colors hover:border-fg active:border-fg md:gap-5 md:p-6"
              >
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-[#0B1430] text-accent md:size-14">
                  <m.icon className="size-6 md:size-7" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-fg-muted">{m.when}</span>
                  <span className="block font-heading text-xl font-bold">{m.title}</span>
                  <span className="mt-1 block leading-snug text-fg-muted">{m.text}</span>
                </span>
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full border border-line-strong transition-colors group-hover:border-accent group-hover:bg-accent group-hover:text-on-accent"
                >
                  <ChevronRight className="size-5" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </ThemeRoot>
  );
}
