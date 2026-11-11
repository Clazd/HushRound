"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CloudSun, Lock, Presentation, Radio, Timer } from "lucide-react";
import { PrimaryButton, ThemeRoot, TrustLine } from "@/components/ui";

const MODES = [
  { key: "timed", title: "Timed", text: "Feedback after a lesson. Comments are mixed and revealed together.", icon: Timer, ready: true },
  { key: "live", title: "Live signals", text: "“I'm lost” and “Too fast” taps, or Class Gate: questions the class approves.", icon: Radio, ready: true },
  { key: "presentations", title: "Presentations", text: "Peer feedback after student presentations.", icon: Presentation, ready: true },
  { key: "sealed", title: "Sealed", text: "End-of-term feedback, sealed until grades are out.", icon: Lock, ready: true },
] as const;

/** H1 Home. "Start a round" → Setup → QR: two taps. */
export default function Home() {
  const router = useRouter();
  return (
    <ThemeRoot theme="day">
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-12 md:py-20">
        <header className="space-y-4">
          <p className="flex items-center gap-2 font-heading text-lg font-bold">
            <CloudSun aria-hidden className="size-6 text-accent-text" /> HushRound
          </p>
          <h1 className="font-heading text-4xl font-bold leading-tight md:text-6xl">Say it straight. Stay unseen.</h1>
          <p className="max-w-2xl text-lg text-fg-muted">
            Anonymous classroom feedback. Students scan a code, write, and their words are rewritten, mixed and revealed
            together, so nobody can tell who said what.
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

        <section aria-labelledby="lab" className="space-y-2">
          <h2 id="lab" className="font-heading text-xl font-semibold">
            Privacy Lab
          </h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li>
              <Link href="/compare" className="font-medium text-accent-text underline" data-testid="link-compare">
                Compare two sections
              </Link>{" "}
              <span className="text-fg-muted">— which topics both struggled with, and nothing else</span>
            </li>
            <li>
              <Link href="/lab" className="font-medium text-accent-text underline" data-testid="link-lab">
                Encrypted tally benchmark
              </Link>{" "}
              <span className="text-fg-muted">— Paillier vs two servers, on this device</span>
            </li>
          </ul>
        </section>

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
