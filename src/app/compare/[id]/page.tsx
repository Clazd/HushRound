"use client";

/**
 * F20 Section compare: both professors' page. The creator waits here and
 * shares the link; the invited professor opens the link (the join token is
 * in the URL fragment, never sent as part of the URL), picks their topics
 * and compares. Each browser computes the result itself.
 */
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Copy, GitCompare, Trash2 } from "lucide-react";
import { HomeLink, PrimaryButton, SecondaryButton, ThemeRoot } from "@/components/ui";
import { CompareResult, TopicPicker } from "@/components/compare";
import { api } from "@/lib/client/api";
import { compareOutcome, type CompareLocal, type CompareOutcome, guestAnswer, ownerFinish } from "@/lib/client/compare";
import { usePoll } from "@/lib/client/hooks";
import { compareStore } from "@/lib/client/storage";
import type { CompareView } from "@/lib/compare/service";

type Local = CompareLocal & { joinToken?: string };

export default function ComparePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const local = useRef<Local | null>(null);
  const invite = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<CompareView | null>(null);
  const [state, setState] = useState<"ok" | "gone" | "forbidden" | "none" | "deleted">("ok");
  const [chosen, setChosen] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<CompareOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const finishing = useRef(false);

  useEffect(() => {
    const j = new URLSearchParams(window.location.hash.slice(1)).get("j");
    try {
      const raw = compareStore.get(id);
      local.current = raw ? (JSON.parse(raw) as Local) : null;
    } catch {
      local.current = null;
    }
    if (j && !local.current) invite.current = j;
    if (j) history.replaceState(null, "", window.location.pathname);
    if (!local.current && !invite.current) setState("none");
    setReady(true);
  }, [id]);

  const token = () => local.current?.token ?? invite.current ?? "";

  const refresh = useCallback(async () => {
    const res = await api<CompareView>(`/api/compare/${id}`, { headers: { "x-compare-token": token() } });
    if (!res.ok) {
      setState(res.status === 404 ? "gone" : res.status === 403 ? "forbidden" : "ok");
      return;
    }
    const v = res.data;
    setView(v);
    const me = local.current;
    if (!me) return;
    // The creator re-blinds the guest's set as soon as it arrives (once).
    if (me.role === "owner" && v.b1 && !v.b2 && !finishing.current) {
      finishing.current = true;
      const b2 = ownerFinish(v, me);
      await api(`/api/compare/${id}`, { method: "POST", headers: { "x-compare-token": me.token }, body: { action: "finish", b2 } });
    }
    const out = compareOutcome(v, me);
    if (out) setOutcome(out);
  }, [id]);

  usePoll(refresh, 3000, ready && state === "ok" && !outcome);

  async function join() {
    if (!view) return;
    setBusy(true);
    setError(null);
    const ans = guestAnswer(view, chosen);
    const res = await api<{ guestToken: string }>(`/api/compare/${id}`, {
      method: "POST",
      headers: { "x-compare-token": invite.current ?? "" },
      body: { action: "join", b1: ans.b1, a2: ans.a2 },
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    local.current = { role: "guest", token: res.data.guestToken, secret: ans.secret, chosen };
    invite.current = null;
    compareStore.set(id, JSON.stringify(local.current));
    void refresh();
  }

  async function remove() {
    if (!window.confirm("Delete this comparison now?")) return;
    await api(`/api/compare/${id}`, { method: "DELETE", headers: { "x-compare-token": token() } });
    compareStore.clear(id);
    setState("deleted");
  }

  const link = typeof window !== "undefined" && local.current?.joinToken ? `${window.location.origin}/compare/${id}#j=${local.current.joinToken}` : "";
  const me = local.current;

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
        <header className="space-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-fg-muted">
            <GitCompare aria-hidden className="size-4" /> Section compare
          </p>
          <h1 className="font-heading text-3xl font-bold">Which topics did both sections struggle with?</h1>
        </header>

        {state === "none" && (
          <p>
            Open the link the other professor sent you, or{" "}
            <Link href="/compare" className="font-semibold text-accent-text underline">
              start a comparison
            </Link>
            .
          </p>
        )}
        {state === "gone" && <p>This comparison has expired or was deleted.</p>}
        {state === "deleted" && <p data-testid="compare-deleted">Deleted.</p>}
        {(state === "deleted" || state === "gone") && <HomeLink />}
        {state === "forbidden" && <p>This link was already used by someone else.</p>}

        {state === "ok" && view && (
          <>
            {outcome ? (
              <CompareResult outcome={outcome} />
            ) : view.role === "invitee" ? (
              <section className="space-y-6" data-testid="compare-invite">
                <p className="text-fg-muted">
                  The other professor picked {view.ownerSize} topic{view.ownerSize === 1 ? "" : "s"}.{" "}
                  {view.mode === "count" ? "You will both learn only how many you have in common." : "You will both learn which topics you have in common."}
                </p>
                <TopicPicker topics={view.topics} chosen={chosen} onChange={setChosen} />
                {error && (
                  <p role="alert" className="text-tag-concern">
                    {error}
                  </p>
                )}
                <PrimaryButton size="lg" full onClick={join} disabled={busy || chosen.length === 0} data-testid="join-compare">
                  {busy ? "Comparing…" : "Compare"}
                </PrimaryButton>
              </section>
            ) : me?.role === "owner" && view.guestSize === null ? (
              <section className="space-y-4 rounded-[var(--radius-card)] bg-surface p-6 elevated" data-testid="compare-waiting">
                <p className="font-semibold">Send this link to the other professor:</p>
                <code className="block break-all rounded-lg bg-raised p-3 text-sm" data-testid="compare-link">
                  {link}
                </code>
                <SecondaryButton
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(link);
                      setCopied(true);
                    } catch {
                      setCopied(false);
                    }
                  }}
                >
                  <Copy aria-hidden className="size-4" /> {copied ? "Copied" : "Copy link"}
                </SecondaryButton>
                <p className="text-fg-muted">Waiting for them… The link works once and expires in 24 hours.</p>
              </section>
            ) : (
              <p className="text-fg-muted">Comparing… waiting for the other browser.</p>
            )}

            {me && (
              <p className="text-sm text-fg-muted">
                You picked {me.chosen.length}; the other side picked {me.role === "owner" ? (view.guestSize ?? "…") : view.ownerSize}.
              </p>
            )}
            {me && (
              <SecondaryButton onClick={remove} data-testid="compare-delete">
                <Trash2 aria-hidden className="size-4" /> Delete now
              </SecondaryButton>
            )}
          </>
        )}
      </main>
    </ThemeRoot>
  );
}
