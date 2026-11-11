"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ShieldCheck } from "lucide-react";
import { PrimaryButton, ThemeRoot } from "@/components/ui";
import { api } from "@/lib/client/api";
import { botCheck } from "@/lib/client/pow";
import { hostKeyStore, hostShareStore, pendingRepShareStore } from "@/lib/client/storage";
import { prepareSealedSession } from "@/lib/client/sealed";
import { CONFIG } from "@/lib/config";

const PRESETS = ["What should I explain again?", "What helped you most today?", "What was confusing?", "One thing to change next time?"];
const SEALED_PRESETS = ["What should stay the same in this course?", "What should change next semester?", "Anything else about this course?"];
const DAY = 86_400_000;
const isoDay = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** H2 Setup. One screen, safe defaults, then Start. */
export default function Setup() {
  const router = useRouter();
  const [prompt, setPrompt] = useState(PRESETS[0]);
  const [timerSec, setTimerSec] = useState<number>(CONFIG.timerPresetsSec[1]);
  const [privacyLevel, setPrivacyLevel] = useState<"standard" | "high">("standard");
  const [k, setK] = useState<number>(CONFIG.defaultK);
  const [classSize, setClassSize] = useState<string>("");
  const [mode, setMode] = useState<"timed" | "live" | "presentations" | "sealed">("timed");
  const [unsealDay, setUnsealDay] = useState(() => isoDay(Date.now() + 30 * DAY));
  const [liveTally, setLiveTally] = useState<"single" | "two-server" | "alert">("single");
  const [alertPercent, setAlertPercent] = useState<number>(CONFIG.twoServer.defaultAlertPercent);
  const [stage, setStage] = useState<string | null>(null);
  const [gate, setGate] = useState(false);
  // The two-server options only appear when this deployment has a Server B (owner's decision: one server by default).
  const [twoServer, setTwoServer] = useState(false);
  useEffect(() => {
    void api<{ twoServer: boolean }>("/api/features").then((r) => r.ok && setTwoServer(r.data.twoServer));
  }, []);
  const [label, setLabel] = useState("");
  const [always, setAlways] = useState(false);
  const [ctxQuestion, setCtxQuestion] = useState("");
  const [ctxOptions, setCtxOptions] = useState("");
  useEffect(() => {
    const m = new URLSearchParams(window.location.search).get("mode");
    if (m === "live" || m === "presentations") setMode(m);
    if (m === "gate") {
      setMode("live");
      setGate(true);
    }
    if (m === "sealed") {
      setMode(m);
      setPrompt(SEALED_PRESETS[0]);
    }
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
    // Sealed: the keys are made HERE, in this browser. Only public keys and the server's share leave it.
    let sealed: Awaited<ReturnType<typeof prepareSealedSession>> | null = null;
    if (mode === "sealed") {
      setStage("Creating the session keys on this device…");
      await new Promise((r) => setTimeout(r, 30)); // let the message paint before the key generation
      const [y, mo, d] = unsealDay.split("-").map(Number);
      sealed = await prepareSealedSession(new Date(y, mo - 1, d).getTime());
      setStage(null);
    }
    const res = await api<{ id: string; hostKey: string }>("/api/sessions", {
      method: "POST",
      body: { ...solved, ...(sealed ? { sealed: sealed.request } : {}), settings: {
          mode,
          prompt,
          timerSec,
          privacyLevel,
          k,
          expectedClassSize: classSize ? size : null,
          label,
          individualComments: always ? "always" : "auto",
          context: ctxQuestion.trim() && ctxList.length >= 2 ? { question: ctxQuestion, options: ctxList } : null,
          liveTally,
          alertPercent,
          gate: mode === "live" && gate,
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
    if (sealed) {
      hostShareStore.set(res.data.id, sealed.hostShare);
      pendingRepShareStore.set(res.data.id, sealed.repShare);
    }
    router.push(`/p/${res.data.id}`);
  }

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
        <header>
          <p className="text-sm font-semibold uppercase tracking-wider text-fg-muted" data-testid="mode-name">
            {mode === "timed" ? "Timed round" : mode === "live" ? "Live signals" : mode === "sealed" ? "Sealed" : "Presentation rounds"}
          </p>
          <h1 className="font-heading text-3xl font-bold">
            {mode === "live" ? "Set up live signals" : mode === "sealed" ? "Set up sealed course feedback" : "Set up your round"}
          </h1>
          {mode === "sealed" && (
            <p className="mt-2 text-fg-muted">
              Students write and rate the course. Everything is encrypted on their phones and stays sealed until the date grades are
              published. Opening it needs two of three key shares: yours, your class rep&apos;s, and HushRound&apos;s (released on that
              date).
            </p>
          )}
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

        {mode === "live" && (
          <fieldset>
            <legend className="mb-2 font-heading text-lg font-semibold">What students can do</legend>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
              {(
                [
                  [false, "Tap signals", "Two buttons: “I'm lost” and “Too fast”. You see noisy counts."],
                  [true, "Class Gate: ask and vote", "Students ask questions and vote. Only what the class approves reaches your screen."],
                ] as const
              ).map(([value, title, text]) => (
                <button
                  key={title}
                  type="button"
                  role="radio"
                  aria-checked={gate === value}
                  onClick={() => setGate(value)}
                  className={`rounded-[var(--radius-input)] border-2 p-3 text-left ${gate === value ? "border-accent bg-raised" : "border-line"}`}
                  data-testid={value ? "live-gate" : "live-taps"}
                >
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm text-fg-muted">{text}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {mode === "sealed" && (
          <label className="block">
            <span className="mb-2 block font-heading text-lg font-semibold">Grades are published on</span>
            <span className="mb-2 block text-sm text-fg-muted">
              HushRound releases its share from this date. Data is kept until opened + 7 days, and never more than 60 days.
            </span>
            <input
              type="date"
              value={unsealDay}
              min={isoDay(Date.now())}
              max={isoDay(Date.now() + CONFIG.sealed.maxUnsealDays * DAY)}
              onChange={(e) => setUnsealDay(e.target.value)}
              className="min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
              data-testid="unseal-date"
            />
          </label>
        )}

        <fieldset className={`space-y-3 ${mode === "timed" || mode === "sealed" ? "" : "hidden"}`}>
          <legend className="mb-2 font-heading text-lg font-semibold">Prompt (optional)</legend>
          <div className="flex flex-wrap gap-2">
            {(mode === "sealed" ? SEALED_PRESETS : PRESETS).map((p) => (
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

        <fieldset className={mode === "live" || mode === "sealed" ? "hidden" : ""}>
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
            {mode === "live" && !gate && twoServer && (
              <fieldset className="sm:col-span-2">
                <legend className="font-medium">How taps are counted (Privacy Lab)</legend>
                <div className="mt-2 grid gap-2" role="radiogroup">
                  {(
                    [
                      ["single", "One server (default)", "Taps are mixed in a pool and released as noisy counts."],
                      ["two-server", "Two servers (demo)", "Each phone splits its tap into two random shares, one per server. Neither server alone sees a tap."],
                      ["alert", "Yes/no alert only (demo)", "The two servers compare their shares in a garbled circuit. You only learn “re-explain needed?”."],
                    ] as const
                  ).map(([value, title, text]) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={liveTally === value}
                      onClick={() => setLiveTally(value)}
                      className={`rounded-[var(--radius-input)] border-2 p-3 text-left ${liveTally === value ? "border-accent bg-raised" : "border-line"}`}
                      data-testid={`tally-${value}`}
                    >
                      <span className="block font-semibold">{title}</span>
                      <span className="block text-sm text-fg-muted">{text}</span>
                    </button>
                  ))}
                </div>
                {liveTally === "alert" && (
                  <label className="mt-3 block">
                    <span className="block font-medium">Alert when at least this % are lost</span>
                    <input
                      type="number"
                      min={5}
                      max={95}
                      value={alertPercent}
                      onChange={(e) => setAlertPercent(Math.max(5, Math.min(95, Number(e.target.value) || 30)))}
                      className="mt-1 min-h-12 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface px-4"
                      data-testid="alert-percent"
                    />
                  </label>
                )}
              </fieldset>
            )}
            <label className={mode === "live" && !gate ? "hidden" : "block"}>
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

        {stage && (
          <p role="status" className="text-fg-muted">
            {stage}
          </p>
        )}
        <PrimaryButton size="lg" full onClick={start} disabled={busy} data-testid="start">
          {busy ? "Starting…" : "Start"}
        </PrimaryButton>
      </main>
    </ThemeRoot>
  );
}
