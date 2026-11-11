"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Presentation, Radio, Timer } from "lucide-react";
import { Wordmark } from "@/components/Logo";
import { PrimaryButton, ThemeRoot, TrustLine } from "@/components/ui";

const MODES = [
  { key: "timed", title: "After class", text: "Students write, and all comments appear together.", icon: Timer, ready: true },
  { key: "live", title: "Live questions", text: "During class. You see only the questions the class agrees with.", icon: Radio, ready: true },
  { key: "presentations", title: "Presentations", text: "Students rate each presenter.", icon: Presentation, ready: true },
  { key: "sealed", title: "End of term", text: "Course feedback, locked until grades are out.", icon: Lock, ready: true },
] as const;

/** H1 Home. "Start a round" → Setup → QR: two taps. */
export default function Home() {
  const router = useRouter();
  return (
    <ThemeRoot theme="day">
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12 md:py-20">
        <header className="space-y-4">
          <p data-testid="brand">
            <Wordmark size={36} />
          </p>
          <h1 className="font-heading text-4xl font-bold leading-tight md:text-6xl">Say it straight. Stay unseen.</h1>
          <p className="max-w-2xl text-lg text-fg-muted">
            Anonymous classroom feedback. Students scan a code and write. Nobody can tell who said what.
          </p>
          <TrustLine />
        </header>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <PrimaryButton size="lg" onClick={() => router.push("/new")} data-testid="start-round">
            Start a round
          </PrimaryButton>
          <p className="text-fg-muted">No sign-up. Nothing to install.</p>
        </div>

        <section aria-labelledby="modes" className="space-y-4">
          <h2 id="modes" className="font-heading text-xl font-semibold">
            Modes
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {MODES.map((m) => (
              <li key={m.key}>
                {m.ready ? (
                  <Link
                    href={m.key === "timed" ? "/new" : `/new?mode=${m.key}`}
                    data-testid={`mode-${m.key}`}
                    className="block h-full rounded-[var(--radius-card)] border-2 border-transparent bg-surface p-5 elevated transition-colors hover:border-accent"
                  >
                    <ModeCard {...m} />
                  </Link>
                ) : (
                  <div className="h-full rounded-[var(--radius-card)] bg-surface p-5 opacity-70" aria-disabled>
                    <ModeCard {...m} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>

        <p className="text-fg-muted">
          Teaching the same course as a colleague?{" "}
          <Link href="/compare" className="font-medium text-accent-text underline" data-testid="link-compare">
            Compare two sections
          </Link>{" "}
          to see which topics both classes struggled with, and nothing else.
        </p>

        <footer className="text-sm text-fg-muted">
          Student with a code?{" "}
          <Link href="/join" className="font-medium text-accent-text underline">
            Join a round
          </Link>
        </footer>
      </main>
    </ThemeRoot>
  );
}

function ModeCard({ title, text, icon: Icon, ready }: { title: string; text: string; icon: typeof Timer; ready: boolean }) {
  return (
    <>
      <div className="mb-2 flex items-center gap-2">
        <Icon aria-hidden className="size-5 text-accent-text" />
        <h3 className="font-heading text-lg font-semibold">{title}</h3>
        {!ready && <span className="ml-auto rounded-full bg-raised px-2 py-0.5 text-xs text-fg-muted">Coming later</span>}
      </div>
      <p className="text-fg-muted">{text}</p>
    </>
  );
}
