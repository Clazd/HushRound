"use client";

/**
 * The long walkthrough for the team: every step of the class demo with the
 * technique behind it, plus combining questions, the per-round setting, the
 * privacy budget, the limits and a code map. With a voice-over.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { Wordmark } from "@/components/Logo";
import { HomeLink, ThemeRoot } from "@/components/ui";

const TeamPlayer = dynamic(() => import("@/demo/team/TeamPlayer"), {
  ssr: false,
  loading: () => <div className="w-full rounded-[var(--radius-card)] border-2 border-line bg-surface" style={{ aspectRatio: "1600 / 1010" }} />,
});

export default function TeamWalkthrough() {
  return (
    <ThemeRoot theme="day">
      <main className="mx-auto flex min-h-dvh flex-col px-4 py-4 md:px-6" style={{ maxWidth: "min(100%, calc((100dvh - 240px) * 1600 / 1010 + 48px))" }}>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" aria-label="HamsRound home" className="rounded-[var(--radius-button)]">
            <Wordmark size={30} />
          </Link>
          <h1 className="font-heading text-xl font-bold md:text-2xl">The full walkthrough, for the team</h1>
          <HomeLink className="min-h-11" />
        </header>
        <TeamPlayer />
      </main>
    </ThemeRoot>
  );
}
