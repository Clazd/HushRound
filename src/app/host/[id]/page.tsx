"use client";

/**
 * H7 Host menu. Meant for the host's own device, never the projector: it is
 * the only page that can show the host key (behind a click), as a backup link.
 */
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Copy, Eye, Trash2, TriangleAlert } from "lucide-react";
import QRCode from "qrcode";
import { JoinedCounter, PrimaryButton, SecondaryButton, ThemeRoot } from "@/components/ui";
import { api } from "@/lib/client/api";
import { usePoll } from "@/lib/client/hooks";
import { hostKeyStore } from "@/lib/client/storage";
import type { HostView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";
import { SealedShares, sealedDate } from "@/components/sealed";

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
    const res = await api<HostView>(`/api/sessions/${id}/host?menu=1`, { headers: { authorization: `Bearer ${keyRef.current}` } });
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
          <p className="text-sm font-semibold uppercase tracking-wider text-fg-muted">Host menu</p>
          <h1 className="font-heading text-2xl font-bold">Keep this off the projector</h1>
          <p className="text-fg-muted">Anyone with the host key controls this session.</p>
        </header>

        {state === "no-key" && <p>This device doesn&apos;t have the host key. Open your backup link here.</p>}
        {state === "forbidden" && <p>The host key on this device doesn&apos;t match this session.</p>}
        {state === "ended" && <p>This session has ended and its data is deleted.</p>}
        {state === "deleted" && <p data-testid="deleted">Session closed. Everything is deleted.</p>}

        {state === "ok" && view && (
          <>
            {view.warnings.map((w) => (
              <p key={w} role="alert" className="flex gap-2 rounded-r-[var(--radius-input)] border-l-4 border-accent bg-surface p-4">
                <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-text" /> {w}
              </p>
            ))}
            <section className="space-y-2 rounded-[var(--radius-card)] bg-surface p-5 elevated">
              <h2 className="font-heading text-lg font-semibold">Session</h2>
              <p>
                Round {view.round.n} · {view.round.phase === "writing" ? (view.round.paused ? "paused" : "writing") : view.round.phase.replace("_", " ")}
              </p>
              <JoinedCounter joined={view.joined} />
              <p className="text-sm text-fg-muted">
                Privacy budget: {Math.round((100 * view.budget.spent) / view.budget.cap)}% used (ε {view.budget.spent.toFixed(1)} of{" "}
                {view.budget.cap.toFixed(1)}).
                {view.budget.remaining < 0.5 && " Numbers will stop updating soon."}
              </p>
              <p className="text-sm text-fg-muted">Auto-deletes at {new Date(view.expiresAt).toLocaleString("en-GB")}.</p>
              {view.sealed && (
                <p className="text-sm text-fg-muted">
                  Sealed until {sealedDate(view.sealed.unsealAfter)}. {view.sealed.collecting ? "Collecting." : "Collection closed."}{" "}
                  {!view.sealed.collecting && (
                    <Link href={`/sealed/${id}`} className="font-semibold text-accent-text underline" data-testid="menu-open-results">
                      Open results
                    </Link>
                  )}
                </p>
              )}
            </section>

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

            {view.sealed && <SealedShares view={view} />}

            {view.reports.length > 0 && (
              <section className="space-y-3 rounded-[var(--radius-card)] bg-surface p-5 elevated" data-testid="reports">
                <h2 className="font-heading text-lg font-semibold">Presenter reports</h2>
                <p className="text-sm text-fg-muted">Each code works once. Let the presenter scan it from this device.</p>
                <ul className="space-y-3">
                  {view.reports.map((rep) => (
                    <ReportQr key={rep.round} id={id} report={rep} />
                  ))}
                </ul>
              </section>
            )}

            <PrimaryButton full onClick={closeAndDelete} data-testid="host-close-delete">
              <Trash2 aria-hidden className="size-4" /> Close &amp; delete now
            </PrimaryButton>
          </>
        )}
      </main>
    </ThemeRoot>
  );
}

/** One-time presenter report QR, shown only after a click and only on the host's device. */
function ReportQr({ id, report }: { id: string; report: HostView["reports"][number] }) {
  const [svg, setSvg] = useState<string | null>(null);
  const url = report.token ? `${window.location.origin}/report/${id}/${report.round}#t=${report.token}` : null;
  return (
    <li className="rounded-lg border border-line p-3" data-testid="report-item">
      <p className="font-medium">
        Round {report.round}
        {report.label ? ` · ${report.label}` : ""}
      </p>
      {report.claimed || !url ? (
        <p className="text-sm text-fg-muted">{report.claimed ? "Opened by the presenter." : "Not available."}</p>
      ) : svg ? (
        <div
          className="mt-2 aspect-square w-56 rounded-lg bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
          role="img"
          aria-label="One-time QR code for the presenter"
          data-testid="report-qr"
          data-url={url}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <SecondaryButton
          className="mt-2"
          onClick={async () => setSvg(await QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#0B1430", light: "#FFFFFF" } }))}
          data-testid="show-report-qr"
        >
          <Eye aria-hidden className="size-4" /> Show one-time QR
        </SecondaryButton>
      )}
    </li>
  );
}
