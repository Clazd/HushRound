"use client";

/**
 * H7 Host menu. Meant for the host's own device, never the projector: it is
 * the only page that can show the host key (behind a click), as a backup link.
 */
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Copy, Download, Eye, Trash2 } from "lucide-react";
import { HomeLink, JoinedCounter, PrimaryButton, SecondaryButton, ThemeRoot } from "@/components/ui";
import { api } from "@/lib/client/api";
import { usePoll } from "@/lib/client/hooks";
import { hostKeyStore } from "@/lib/client/storage";
import type { HostView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";

export default function HostMenu({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const keyRef = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<HostView | null>(null);
  const [state, setState] = useState<"ok" | "no-key" | "ended" | "deleted" | "forbidden">("ok");
  const [showLink, setShowLink] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // A backup link carries the key in the fragment, which is never sent to the server.
    const m = window.location.hash.match(/k=([A-Za-z0-9_-]{20,})/);
    if (m) {
      hostKeyStore.set(id, m[1]);
      history.replaceState(null, "", window.location.pathname);
    }
    keyRef.current = hostKeyStore.get(id);
    setState(keyRef.current ? "ok" : "no-key");
    setReady(true);
  }, [id]);

  const refresh = useCallback(async () => {
    if (!keyRef.current) return;
    const res = await api<HostView>(`/api/sessions/${id}/host`, { headers: { authorization: `Bearer ${keyRef.current}` } });
    if (res.ok) setView(res.data);
    else if (res.status === 404) setState((s) => (s === "deleted" ? s : "ended"));
    else if (res.status === 403) setState("forbidden");
  }, [id]);
  usePoll(refresh, CONFIG.pollMs, ready && state === "ok");

  const backupLink = typeof window === "undefined" || !keyRef.current ? "" : `${window.location.origin}/host/${id}#k=${keyRef.current}`;

  async function closeAndDelete() {
    if (!window.confirm("Close this session and delete everything now?")) return;
    const res = await api(`/api/sessions/${id}`, { method: "DELETE", headers: { authorization: `Bearer ${keyRef.current}` } });
    if (res.ok) {
      hostKeyStore.clear(id);
      keyRef.current = null;
      setState("deleted");
    }
  }

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto max-w-lg space-y-6 px-6 py-8">
        <header>
          <h1 className="font-heading text-3xl font-extrabold">Host menu</h1>
          <p className="mt-1 font-medium">Keep this off the projector.</p>
          <p className="text-fg-muted">Anyone with the host key controls this session.</p>
        </header>

        {state === "no-key" && <p>This device doesn&apos;t have the host key. Open your backup link here.</p>}
        {state === "forbidden" && <p>The host key on this device doesn&apos;t match this session.</p>}
        {state === "ended" && <p>This session has ended and its data is deleted.</p>}
        {state === "deleted" && <p data-testid="deleted">Session closed. Everything is deleted.</p>}
        {state !== "ok" && <HomeLink />}

        {state === "ok" && view && (
          <>
            <section className="space-y-2 rounded-[var(--radius-card)] bg-surface p-5 elevated">
              <h2 className="font-heading text-lg font-semibold">Session</h2>
              <p data-testid="menu-status">
                {view.gate.ended ? "Ended" : "Open"}: {view.gate.approvals} question{view.gate.approvals === 1 ? "" : "s"} approved so far
              </p>
              <JoinedCounter joined={view.joined} />
              <p className="text-sm text-fg-muted">Auto-deletes at {new Date(view.expiresAt).toLocaleString("en-GB")}.</p>
            </section>

            <section className="space-y-3 rounded-[var(--radius-card)] bg-surface p-5 elevated">
              <h2 className="font-heading text-lg font-semibold">Questions on the screen</h2>
              <p className="text-sm text-fg-muted">
                Keep a copy to answer them later. They leave the screen and are deleted when the next vote starts, and Close &amp; delete removes them too.
              </p>
              <SecondaryButton onClick={() => downloadQuestions(view)} disabled={view.gate.approved.length === 0} data-testid="download-questions">
                <Download aria-hidden className="size-4" /> Download ({view.gate.approved.length})
              </SecondaryButton>
            </section>

            <details className="rounded-[var(--radius-card)] bg-surface p-5 elevated" data-testid="privacy-details">
              <summary className="cursor-pointer font-heading text-lg font-semibold">Privacy details</summary>
              <div className="mt-3 space-y-2 text-sm text-fg-muted">
                <p>
                  Each vote result adds a little random noise, so no single student&apos;s vote can be worked out. Every decision has
                  the same privacy cost, ε = {CONFIG.epsilon.gateDecision}, and this session has used ε ={" "}
                  <span className="tabular" data-testid="eps-spent">{view.budget.spent}</span> in total.
                </p>
                <p>
                  There is no session cap: a cap would only push you to start a new session, and linking sessions together would mean
                  tracking students, which HamsRound never does.
                </p>
              </div>
            </details>

            <section className="space-y-3 rounded-[var(--radius-card)] bg-surface p-5 elevated">
              <h2 className="font-heading text-lg font-semibold">Host-key backup link</h2>
              <p className="text-sm text-fg-muted">Open it on another device to control this session from there.</p>
              {showLink ? (
                <>
                  <code className="block break-all rounded-lg bg-raised p-3 text-sm" data-testid="backup-link">
                    {backupLink}
                  </code>
                  <SecondaryButton
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(backupLink);
                        setCopied(true);
                      } catch {
                        setCopied(false);
                      }
                    }}
                  >
                    <Copy aria-hidden className="size-4" /> {copied ? "Copied" : "Copy link"}
                  </SecondaryButton>
                </>
              ) : (
                <SecondaryButton onClick={() => setShowLink(true)}>
                  <Eye aria-hidden className="size-4" /> Show backup link
                </SecondaryButton>
              )}
            </section>

            <PrimaryButton full onClick={closeAndDelete} data-testid="host-close-delete">
              <Trash2 aria-hidden className="size-4" /> Close &amp; delete now
            </PrimaryButton>
          </>
        )}
      </main>
    </ThemeRoot>
  );
}

/** A plain-text file of the approved questions, built in the browser: no request is made. */
function downloadQuestions(view: HostView) {
  const lines = [`HamsRound: questions approved by the class (${new Date().toLocaleString("en-GB")})`, ""];
  view.gate.approved.forEach((a, i) => {
    lines.push(`${i + 1}.`);
    for (const b of a.bullets) lines.push(`   ${b}`);
    lines.push("");
  });
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "hamsround-questions.txt";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
