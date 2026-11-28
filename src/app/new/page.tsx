"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { Wordmark } from "@/components/Logo";
import { PrimaryButton, ThemeRoot } from "@/components/ui";
import { api } from "@/lib/client/api";
import { botCheck } from "@/lib/client/pow";
import { hostKeyStore } from "@/lib/client/storage";
import { CONFIG } from "@/lib/config";

/** H2 Setup. One screen, safe defaults, then Start. */
export default function Setup() {
  const router = useRouter();
  const [privacyLevel, setPrivacyLevel] = useState<"standard" | "high">("standard");
  const [k, setK] = useState<number>(CONFIG.defaultK);
  const [classSize, setClassSize] = useState<string>("");
  const [agreeShare, setAgreeShare] = useState<number>(CONFIG.gate.questionTau);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Start the bot check as soon as the page opens so Start feels instant.
  const pow = useRef<ReturnType<typeof botCheck> | null>(null);
  useEffect(() => {
    pow.current = botCheck("create");
  }, []);

  const size = Number(classSize);
  const tiny = classSize !== "" && size > 0 && size < CONFIG.minMeaningfulClassSize;

  async function start() {
    setBusy(true);
    setError(null);
    const solved = (await (pow.current ?? botCheck("create"))) ?? (await botCheck("create"));
    pow.current = null;
    if (!solved) {
      setBusy(false);
      setError("Couldn't reach HushRound. Check your connection.");
      return;
    }
    const res = await api<{ id: string; hostKey: string }>("/api/sessions", {
      method: "POST",
      body: { ...solved, settings: { privacyLevel, k, agreeShare, expectedClassSize: classSize ? size : null } },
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
          <Link href="/" aria-label="HushRound home" className="inline-block rounded-[var(--radius-button)]">
            <Wordmark size={30} />
          </Link>
          <h1 className="mt-8 font-heading text-4xl font-extrabold" data-testid="mode-name">
            Live questions
          </h1>
          <p className="mt-2 text-fg-muted">Students ask and vote. You only see questions the class agrees with.</p>
        </header>

        <ol className="space-y-2 text-fg-muted">
          <li>1. Students scan the code on your screen.</li>
          <li>2. Each question is reworded so nobody can tell who wrote it, then shown to the class in batches.</li>
          <li>3. The class votes for {CONFIG.gate.voteWindowSec} seconds. If enough voters agree, the question appears on your screen.</li>
        </ol>

        <fieldset>
          <legend className="mb-2 font-heading text-lg font-semibold">A question reaches your screen when</legend>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
            {(
              [
                [0.5, "About half the voters agree", "Recommended. Only questions many students share."],
                [0.3, "About a third agree", "A confused minority is heard too. The screen fills up sooner."],
              ] as const
            ).map(([value, label, text]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={agreeShare === value}
                onClick={() => setAgreeShare(value)}
                className={`min-h-12 rounded-[var(--radius-input)] border-2 p-3 text-left ${agreeShare === value ? "border-fg bg-surface" : "border-line hover:border-line-strong"}`}
                data-testid={`agree-${value}`}
              >
                <span className="block font-semibold">{label}</span>
                <span className="text-sm text-fg-muted">{text}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-fg-muted">
            Up to {CONFIG.gate.maxApprovals} questions can reach your screen per session (about 3 in classes under {CONFIG.gate.smallClassBelow}), so
            nobody&apos;s votes can be worked out by asking the same thing again and again.
          </p>
        </fieldset>

        <details className="rounded-[var(--radius-input)] border border-line p-4">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold">
            <ChevronDown aria-hidden className="size-4" /> More options
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 font-medium">Privacy level</legend>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
                {(
                  [
                    ["standard", "Standard", "Recommended."],
                    ["high", "High", "Extra protection, fewer questions per session."],
                  ] as const
                ).map(([value, label, text]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={privacyLevel === value}
                    onClick={() => setPrivacyLevel(value)}
                    className={`min-h-12 rounded-[var(--radius-input)] border-2 p-3 text-left ${privacyLevel === value ? "border-fg bg-surface" : "border-line hover:border-line-strong"}`}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <ShieldCheck aria-hidden className="size-4" /> {label}
                    </span>
                    <span className="text-sm text-fg-muted">{text}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="block font-medium">Minimum voters per question</span>
              <span className="block text-sm text-fg-muted">No question reaches your screen with fewer.</span>
              <input
                type="number"
                min={CONFIG.minK}
                max={CONFIG.maxK}
                value={k}
                onChange={(e) => setK(Math.max(CONFIG.minK, Math.min(CONFIG.maxK, Number(e.target.value) || CONFIG.minK)))}
                className="mt-1 min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
              />
            </label>
            <label className="block">
              <span className="block font-medium">Expected class size</span>
              <span className="block text-sm text-fg-muted">We warn you if many more devices join.</span>
              <input
                type="number"
                min={1}
                inputMode="numeric"
                value={classSize}
                onChange={(e) => setClassSize(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
              />
            </label>
          </div>
        </details>

        {tiny && (
          <p role="alert" className="rounded-[var(--radius-input)] border-l-4 border-accent bg-surface p-4">
            With fewer than {CONFIG.minMeaningfulClassSize} students, anonymity can&apos;t be meaningful. HushRound will still
            hold back questions with fewer than {k} voters.
          </p>
        )}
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
