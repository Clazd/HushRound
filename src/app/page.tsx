"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { LogoMark, Wordmark } from "@/components/Logo";
import { PrimaryButton, ThemeRoot } from "@/components/ui";

/** The four modes, in the order they happen across a course. */
const MODES = [
  { key: "live", when: "During class", title: "Live questions", text: "Students ask and vote. Only questions the class agrees with reach your screen." },
  { key: "timed", when: "End of a lecture", title: "After class", text: "A few minutes to write. Every comment appears at the same moment." },
  { key: "presentations", when: "Presentation day", title: "Presentations", text: "The class rates each presenter. Only the presenter sees the result." },
  { key: "sealed", when: "Last week of term", title: "End of term", text: "Stays locked until grades are out." },
] as const;

/** H1 Home. "Start a round" → Setup → QR: two taps. */
export default function Home() {
  const router = useRouter();
  return (
    <ThemeRoot theme="day">
      <section data-theme="night" className="bg-bg text-fg">
        <div className="mx-auto max-w-6xl px-6 pb-16 pt-6 md:pb-24">
          <nav className="flex items-center justify-between">
            <span data-testid="brand">
              <Wordmark size={34} />
            </span>
            <Link href="/join" className="rounded-[var(--radius-button)] px-3 py-2 font-medium text-fg-muted hover:text-fg">
              I have a code
            </Link>
          </nav>

          <div className="mt-12 grid items-center gap-10 md:mt-16 md:grid-cols-[1fr_auto] md:gap-16">
            <div className="max-w-2xl">
              <h1 className="font-heading text-5xl font-extrabold leading-[1.02] md:text-7xl">
                Say it straight.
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
            <LogoMark animated className="order-first size-36 md:order-none md:size-[300px]" />
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-6 py-14 md:py-20">
        <h2 id="modes" className="font-heading text-2xl font-bold md:text-3xl">
          When do you want feedback?
        </h2>
        <ol aria-labelledby="modes" className="relative mt-10 grid gap-0 md:grid-cols-4 md:gap-6">
          {/* The course runs left to right; on phones, top to bottom. */}
          <span aria-hidden className="absolute bottom-3 left-[5px] top-3 w-px bg-line-strong/40 md:bottom-auto md:left-0 md:right-0 md:top-[5px] md:h-px md:w-auto" />
          {MODES.map((m) => (
            <li key={m.key} className="relative pb-8 pl-8 last:pb-0 md:pb-0 md:pl-0 md:pt-9">
              <span aria-hidden className="absolute left-0 top-1.5 size-[11px] rounded-full border-2 border-bg bg-accent md:top-0" />
              <Link
                href={m.key === "timed" ? "/new" : `/new?mode=${m.key}`}
                data-testid={`mode-${m.key}`}
                className="group block rounded-[var(--radius-button)] outline-offset-4"
              >
                <span className="block text-sm font-medium text-fg-muted">{m.when}</span>
                <span className="mt-1 flex items-center gap-2 font-heading text-xl font-bold group-hover:text-accent-text">
                  {m.title}
                  <ArrowRight aria-hidden className="size-4 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                </span>
                <span className="mt-2 block leading-relaxed text-fg-muted">{m.text}</span>
              </Link>
            </li>
          ))}
        </ol>
      </main>
    </ThemeRoot>
  );
}
