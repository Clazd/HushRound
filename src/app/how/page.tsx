"use client";

/**
 * The demo on its own page, sized to fit one screen (for a projector or a
 * presentation). `/how?course=1` adds the technique behind each step (for the
 * COE 426 presentation); the normal view keeps the app's plain words.
 */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/Logo";
import { HomeLink, ThemeRoot } from "@/components/ui";

const DemoPlayer = dynamic(() => import("@/demo/DemoPlayer"), {
  ssr: false,
  loading: () => <div className="aspect-video w-full rounded-[var(--radius-card)] border-2 border-line bg-surface" />,
});

export default function How() {
  const [course, setCourse] = useState(false);
  useEffect(() => {
    setCourse(new URLSearchParams(window.location.search).get("course") === "1");
  }, []);

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto flex min-h-dvh flex-col px-4 py-4 md:px-6" style={{ maxWidth: "min(100%, calc((100dvh - 190px) * 16 / 9 + 48px))" }}>
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link href="/" aria-label="HamsRound home" className="rounded-[var(--radius-button)]">
            <Wordmark size={30} />
          </Link>
          <h1 className="font-heading text-xl font-bold md:text-2xl">How a question reaches the professor</h1>
          <HomeLink className="min-h-11" />
        </header>
        <DemoPlayer course={course} buttons="chapters" />
      </main>
    </ThemeRoot>
  );
}
