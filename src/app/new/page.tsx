"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { PrimaryButton, ThemeRoot } from "@/components/ui";
import { api } from "@/lib/client/api";
import { botCheck } from "@/lib/client/pow";
import { hostKeyStore } from "@/lib/client/storage";
import { CONFIG } from "@/lib/config";

const PRESETS = ["What should I explain again?", "What helped you most today?", "What was confusing?", "One thing to change next time?"];

/** H2 Setup. One screen, safe defaults, then Start. */
export default function Setup() {
  const router = useRouter();
  const [prompt, setPrompt] = useState(PRESETS[0]);
  const [timerSec, setTimerSec] = useState<number>(CONFIG.timerPresetsSec[1]);
  const [privacyLevel, setPrivacyLevel] = useState<"standard" | "high">("standard");
  const [k, setK] = useState<number>(CONFIG.defaultK);
  const [classSize, setClassSize] = useState<string>("");
  const [mode, setMode] = useState<"timed" | "live" | "presentations">("timed");
  const [label, setLabel] = useState("");
  const [always, setAlways] = useState(false);
  const [ctxQuestion, setCtxQuestion] = useState("");
  const [ctxOptions, setCtxOptions] = useState("");
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("mode");
    if (m === "live" || m === "presentations") setMode(m);
  }, []);
  const ctxList = ctxOptions.split(",").map((o) => o.trim()).filter(Boolean);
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
      body: { ...solved, settings: {
          mode,
          prompt,
          timerSec,
          privacyLevel,
          k,
          expectedClassSize: classSize ? size : null,
          label,
          individualComments: always ? "always" : "auto",
          context: ctxQuestion.trim() && ctxList.length >= 2 ? { question: ctxQuestion, options: ctxList } : null,
        },
      },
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
          <p className="text-sm font-semibold uppercase tracking-wider text-fg-muted" data-testid="mode-name">
            {mode === "timed" ? "Timed round" : mode === "live" ? "Live signals" : "Presentation rounds"}
          </p>
          <h1 className="font-heading text-3xl font-bold">{mode === "live" ? "Set up live signals" : "Set up your round"}</h1>
          {mode === "live" && <p className="mt-2 text-fg-muted">Students tap “I&apos;m lost” or “Too fast”. Taps are mixed and shown as noisy counts, at most once a minute.</p>}
          {mode === "presentations" && <p className="mt-2 text-fg-muted">The class rates each presenter. Each report goes only to that presenter, through a one-time code. To protect the raters, one session gives rating averages to 2 presenters; start a new session for the next ones (comments are not limited).</p>}
        </header>

        {mode === "presentations" && (
          <label className="block">
            <span className="mb-2 block font-heading text-lg font-semibold">First presenter</span>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              placeholder="Presenter 1"
              className="min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
              data-testid="presenter-label"
            />
          </label>
        )}

        <fieldset className={`space-y-3 ${mode === "timed" ? "" : "hidden"}`}>
          <legend className="mb-2 font-heading text-lg font-semibold">Prompt (optional)</legend>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPrompt(p)}
                aria-pressed={prompt === p}
                className={`min-h-11 rounded-full border px-4 text-sm ${prompt === p ? "border-accent bg-accent text-on-accent" : "border-line-strong"}`}
              >
                {p}
              </button>
            ))}
          </div>
          <label className="block">
            <span className="sr-only">Prompt</span>
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={200}
              className="min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
              placeholder="Ask anything, or leave empty"
            />
          </label>
        </fieldset>

        <fieldset className={mode === "live" ? "hidden" : ""}>
          <legend className="mb-2 font-heading text-lg font-semibold">Timer</legend>
          <div className="flex gap-2" role="radiogroup">
            {CONFIG.timerPresetsSec.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={timerSec === s}
                onClick={() => setTimerSec(s)}
                className={`min-h-12 flex-1 rounded-full border font-semibold ${timerSec === s ? "border-accent bg-accent text-on-accent" : "border-line-strong"}`}
              >
                {s / 60} min
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2 font-heading text-lg font-semibold">Privacy level</legend>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
            {(
              [
                ["standard", "Standard", "Good protection with useful numbers."],
                ["high", "High", "Twice the noise on every number."],
              ] as const
            ).map(([value, label, text]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={privacyLevel === value}
                onClick={() => setPrivacyLevel(value)}
                className={`min-h-12 rounded-[var(--radius-input)] border-2 p-3 text-left ${privacyLevel === value ? "border-accent bg-raised" : "border-line"}`}
              >
                <span className="flex items-center gap-2 font-semibold">
                  <ShieldCheck aria-hidden className="size-4" /> {label}
                </span>
                <span className="text-sm text-fg-muted">{text}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <details className="rounded-[var(--radius-input)] border border-line p-4">
          <summary className="flex cursor-pointer items-center gap-2 font-semibold">
            <ChevronDown aria-hidden className="size-4" /> More options
          </summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className={mode === "live" ? "hidden" : "block"}>
              <span className="block font-medium">Minimum responses to reveal (k)</span>
              <span className="block text-sm text-fg-muted">Results stay hidden below this. Never below {CONFIG.minK}.</span>
              <input
                type="number"
                min={CONFIG.minK}
                max={CONFIG.maxK}
                value={k}
                onChange={(e) => setK(Math.max(CONFIG.minK, Math.min(CONFIG.maxK, Number(e.target.value) || CONFIG.minK)))}
                className="mt-1 min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
              />
            </label>
            {mode === "timed" && (
              <>
                <label className="flex items-start gap-3 sm:col-span-2">
                  <input type="checkbox" checked={always} onChange={(e) => setAlways(e.target.checked)} className="mt-1 size-5" data-testid="always-individual" />
                  <span>
                    <span className="block font-medium">Always show individual comments</span>
                    <span className="block text-sm text-fg-muted">By default, classes under 15 only see points made by several students.</span>
                  </span>
                </label>
                <label className="block sm:col-span-2">
                  <span className="block font-medium">Context question (optional, one per session)</span>
                  <span className="block text-sm text-fg-muted">Students answer by tapping. Groups are shown only when it is safe.</span>
                  <input
                    value={ctxQuestion}
                    onChange={(e) => setCtxQuestion(e.target.value)}
                    maxLength={120}
                    placeholder="Which section are you in?"
                    className="mt-1 min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
                    data-testid="ctx-question"
                  />
                  <input
                    value={ctxOptions}
                    onChange={(e) => setCtxOptions(e.target.value)}
                    placeholder="Choices, separated by commas (2 to 5): Section 01, Section 02"
                    aria-label="Choices, separated by commas"
                    className="mt-2 min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
                    data-testid="ctx-options"
                  />
                </label>
              </>
            )}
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
            hide results below k.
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
