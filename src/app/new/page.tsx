"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/Logo";
import { PrimaryButton, ThemeRoot } from "@/components/ui";
import { api } from "@/lib/client/api";
import { botCheck } from "@/lib/client/pow";
import { hostKeyStore } from "@/lib/client/storage";
import { CONFIG } from "@/lib/config";

/** H2 Setup. One screen, safe defaults, then Start. */
export default function Setup() {
  const router = useRouter();
  const [agreeShare, setAgreeShare] = useState<number>(CONFIG.gate.questionTau);
  const [perRound, setPerRound] = useState<number>(CONFIG.gate.perRound);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Start the bot check as soon as the page opens so Start feels instant.
  const pow = useRef<ReturnType<typeof botCheck> | null>(null);
  useEffect(() => {
    pow.current = botCheck("create");
  }, []);

  async function start() {
    setBusy(true);
    setError(null);
    const solved = (await (pow.current ?? botCheck("create"))) ?? (await botCheck("create"));
    pow.current = null;
    if (!solved) {
      setBusy(false);
      setError("Couldn't reach HamsRound. Check your connection.");
      return;
    }
    const res = await api<{ id: string; hostKey: string }>("/api/sessions", {
      method: "POST",
      body: { ...solved, settings: { agreeShare, perRound } },
    });
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      pow.current = botCheck("create");
      return;
    }
    hostKeyStore.set(res.data.id, res.data.hostKey);
    router.push(`/p/${res.data.id}`);
  }

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
        <header>
          <Link href="/" aria-label="HamsRound home" className="inline-block rounded-[var(--radius-button)]">
            <Wordmark size={30} />
          </Link>
          <h1 className="mt-8 font-heading text-4xl font-extrabold" data-testid="mode-name">
            Live questions
          </h1>
          <p className="mt-2 text-fg-muted">Students ask and vote. You only see questions the class agrees with.</p>
        </header>

        <ol className="space-y-2 text-fg-muted">
          <li>1. Students scan the code on your screen.</li>
          <li>2. Each question is reworded so nobody can tell who wrote it, then waits with the others.</li>
          <li>
            3. When you tap Start vote, the waiting questions go to the class together (at least {CONFIG.mix.b}). The class votes for{" "}
            {CONFIG.gate.voteWindowSec} seconds. If enough voters agree, the question appears on your screen until the next vote starts.
          </li>
        </ol>

        <Choice
          legend="A question reaches your screen when"
          value={agreeShare}
          onChange={setAgreeShare}
          testId="agree"
          options={[
            [0.5, "About half the class agrees", "Recommended. Only questions many students share."],
            [0.3, "About a third agrees", "A confused minority is heard too, so more questions come through."],
          ]}
        />

        <Choice
          legend="Questions on your screen at once"
          value={perRound}
          onChange={setPerRound}
          testId="per-round"
          options={[
            [3, "3 questions", "Short and focused."],
            [5, "5 questions", "Recommended for most lectures."],
            [8, "8 questions", "A big or busy class."],
          ]}
        />
        <p className="-mt-4 text-sm text-fg-muted">
          If the class approves more, the rest wait and come first next round. Similar questions are combined into one before the
          vote.
        </p>

        <p className="text-sm text-fg-muted">You can start right away: the choices above are already set to what suits most classes.</p>

        {error && (
          <p role="alert" className="text-tag-concern">
            {error}
          </p>
        )}

        <PrimaryButton size="lg" full onClick={start} disabled={busy} data-testid="start">
          {busy ? "Starting…" : "Start"}
        </PrimaryButton>
      </main>
    </ThemeRoot>
  );
}

/** One plain-language choice, the recommended option already picked. */
function Choice({
  legend,
  value,
  onChange,
  options,
  testId,
}: {
  legend: string;
  value: number;
  onChange: (v: number) => void;
  options: readonly (readonly [number, string, string])[];
  testId: string;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-heading text-lg font-semibold">{legend}</legend>
      <div className={`grid gap-2 ${options.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`} role="radiogroup">
        {options.map(([v, label, text]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`min-h-12 rounded-[var(--radius-input)] border-2 p-3 text-left ${value === v ? "border-fg bg-surface" : "border-line hover:border-line-strong"}`}
            data-testid={`${testId}-${v}`}
          >
            <span className="block font-semibold">{label}</span>
            <span className="text-sm text-fg-muted">{text}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
