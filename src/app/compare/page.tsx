"use client";

/**
 * F20 Section compare: create a compare link (§8.10). No accounts: this
 * browser picks a secret, blinds its chosen topics and sends only the
 * blinded points and the shared topic list.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GitCompare } from "lucide-react";
import { PrimaryButton, SecondaryButton, ThemeRoot } from "@/components/ui";
import { TopicPicker } from "@/components/compare";
import { api } from "@/lib/client/api";
import { prepareOwner } from "@/lib/client/compare";
import { botCheck } from "@/lib/client/pow";
import { compareStore } from "@/lib/client/storage";

const parseTopics = (text: string) => {
  const seen = new Set<string>();
  return text
    .split(/\n/)
    .map((t) => t.replace(/\s+/g, " ").trim().slice(0, 80))
    .filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
};

export default function NewCompare() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [mode, setMode] = useState<"items" | "count">("items");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pow = useRef<ReturnType<typeof botCheck> | null>(null);
  useEffect(() => {
    pow.current = botCheck("create");
  }, []);
  const topics = parseTopics(text);
  const valid = topics.length >= 2 && topics.length <= 60;

  async function create() {
    setBusy(true);
    setError(null);
    const solved = (await (pow.current ?? botCheck("create"))) ?? (await botCheck("create"));
    pow.current = null;
    const prep = prepareOwner(topics, chosen, mode);
    const res = await api<{ id: string; ownerToken: string; joinToken: string }>("/api/compare", { method: "POST", body: { ...solved, ...prep.body } });
    if (!res.ok) {
      setBusy(false);
      setError(res.error);
      pow.current = botCheck("create");
      return;
    }
    compareStore.set(res.data.id, JSON.stringify({ role: "owner", token: res.data.ownerToken, secret: prep.secret, chosen, joinToken: res.data.joinToken }));
    router.push(`/compare/${res.data.id}`);
  }

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
        <header className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-fg-muted">
            <GitCompare aria-hidden className="size-4" /> Section compare
          </p>
          <h1 className="font-heading text-3xl font-bold">Compare two sections</h1>
          <p className="text-fg-muted">
            You and another professor teaching the same course find out which topics <em>both</em> sections struggled with, and nothing
            else. It runs in your two browsers with private set intersection; HushRound only passes on random-looking points.
          </p>
        </header>

        <label className="block">
          <span className="mb-1 block font-heading text-lg font-semibold">Shared topic list</span>
          <span className="mb-2 block text-sm text-fg-muted">One per line, e.g. the syllabus slides. The other professor sees this list.</span>
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              const next = parseTopics(e.target.value);
              setChosen((c) => c.filter((t) => next.includes(t)));
            }}
            rows={6}
            className="w-full rounded-[var(--radius-input)] border border-line-strong bg-surface p-3"
            placeholder={"Slide 1\nSlide 2\n…"}
            data-testid="topic-list"
          />
          <SecondaryButton className="mt-2" onClick={() => setText(Array.from({ length: 30 }, (_, i) => `Slide ${i + 1}`).join("\n"))}>
            Use Slide 1 – Slide 30
          </SecondaryButton>
        </label>

        {valid && <TopicPicker topics={topics} chosen={chosen} onChange={setChosen} />}

        <fieldset>
          <legend className="mb-2 font-heading text-lg font-semibold">What you both learn</legend>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
            {(
              [
                ["items", "The shared topics", "“Both sections: Slide 14, Slide 22.”"],
                ["count", "Only how many", "“2 topics in common.” (PSI-cardinality)"],
              ] as const
            ).map(([value, title, text2]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => setMode(value)}
                className={`rounded-[var(--radius-input)] border-2 p-3 text-left ${mode === value ? "border-accent bg-raised" : "border-line"}`}
                data-testid={`compare-mode-${value}`}
              >
                <span className="block font-semibold">{title}</span>
                <span className="block text-sm text-fg-muted">{text2}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <p className="text-sm text-fg-muted">
          Limit: each side picks at most 5 topics, and each side sees how many the other picked, so nobody can submit every topic to
          learn the other&apos;s whole list.
        </p>
        {error && (
          <p role="alert" className="text-tag-concern">
            {error}
          </p>
        )}
        <PrimaryButton size="lg" full onClick={create} disabled={busy || !valid || chosen.length === 0} data-testid="create-compare">
          {busy ? "Creating…" : "Create compare link"}
        </PrimaryButton>
      </main>
    </ThemeRoot>
  );
}
