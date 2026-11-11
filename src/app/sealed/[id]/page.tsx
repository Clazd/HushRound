"use client";

/**
 * Opening a Sealed session (F16 + F17), on the host's own device.
 *
 * The browser fetches only ciphertexts and noisy encrypted totals, rebuilds
 * K from two shares (never sent anywhere), decrypts, checks the server's
 * signature on each comment, applies the k-threshold and turns the noisy
 * totals into averages.
 */
import { use, useCallback, useEffect, useRef, useState } from "react";
import { Download, LockOpen } from "lucide-react";
import { PrimaryButton, SecondaryButton, ThemeRoot } from "@/components/ui";
import { Wordmark } from "@/components/Logo";
import { SealedResultsView, sealedDate } from "@/components/sealed";
import { api } from "@/lib/client/api";
import { openSealedResults, type OpenedSealed, WrongShares } from "@/lib/client/sealed";
import { hostKeyStore, hostShareStore } from "@/lib/client/storage";
import { NotEnoughShares } from "@/lib/crypto/sealed";
import { buildPdf, type PdfLine } from "@/lib/pdf/minipdf";
import { TAG_LABELS } from "@/lib/rewrite/types";
import type { SealedOpenerData } from "@/lib/session/sealed";

export default function OpenSealed({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const keyRef = useRef<string | null>(null);
  const [state, setState] = useState<"loading" | "no-key" | "collecting" | "ready" | "ended" | "forbidden">("loading");
  const [data, setData] = useState<SealedOpenerData | null>(null);
  const [hostShare, setHostShare] = useState<string | null>(null);
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<OpenedSealed | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api<SealedOpenerData>(`/api/sessions/${id}/sealed`, { headers: { authorization: `Bearer ${keyRef.current}` } });
    if (res.ok) {
      setData(res.data);
      setState("ready");
    } else if (res.status === 409) setState("collecting");
    else if (res.status === 403) setState("forbidden");
    else setState("ended");
  }, [id]);

  useEffect(() => {
    keyRef.current = hostKeyStore.get(id);
    setHostShare(hostShareStore.get(id));
    if (!keyRef.current) setState("no-key");
    else void load();
  }, [id, load]);

  const shares = [hostShare, data?.serverShare ?? null, pasted.trim() || null].filter((s): s is string => !!s);

  async function open() {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      const opened = await openSealedResults(data, shares);
      setResult(opened);
      setPasted("");
      // Early path: tell the server it was opened, so the 7-day clock starts.
      if (!data.serverShare) await api(`/api/sessions/${id}/sealed`, { method: "POST", headers: { authorization: `Bearer ${keyRef.current}` }, body: { action: "opened" } });
    } catch (err) {
      setError(
        err instanceof NotEnoughShares
          ? "Two different keys are needed."
          : err instanceof WrongShares
            ? "This key doesn't open these results. Check it and try again."
            : "Couldn't open the results.",
      );
    }
    setBusy(false);
  }

  function exportPdf() {
    if (!data || !result) return;
    const lines: PdfLine[] = [
      { text: "HushRound end-of-term feedback", size: 22, bold: true },
      { text: `Opened ${new Date().toLocaleString("en-GB")}`, size: 10, color: [0.29, 0.333, 0.471] },
    ];
    if (result.averages) {
      lines.push({ text: "Course ratings (out of 5, approximate)", size: 14, bold: true, gapBefore: 14 });
      for (const [k, v] of Object.entries(result.averages)) lines.push({ text: `${k}: ${v.display}`, size: 12 });
    }
    lines.push({ text: data.prompt ?? "Comments", size: 14, bold: true, gapBefore: 14 });
    if (!result.comments) lines.push({ text: "Not enough responses to show." });
    else
      result.comments.forEach((c, i) => {
        lines.push({ text: `${i + 1}. [${TAG_LABELS[c.tag]}]`, size: 10, bold: true, gapBefore: 8 });
        for (const b of c.bullets) lines.push({ text: `- ${b}`, size: 11, indent: 12 });
      });
    const url = URL.createObjectURL(new Blob([buildPdf(lines, "HushRound sealed feedback") as BlobPart], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "hushround-sealed.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <ThemeRoot theme="day">
      <main className="mx-auto max-w-4xl space-y-8 px-6 py-10">
        <header className="space-y-3">
          <Wordmark size={36} />
          <h1 className="font-heading text-3xl font-bold">Open sealed feedback</h1>
        </header>

        {state === "loading" && <p className="text-fg-muted">Loading…</p>}
        {state === "no-key" && <p>This device doesn&apos;t have the host key. Open your host-key backup link here first.</p>}
        {state === "forbidden" && <p>The host key on this device doesn&apos;t match this session.</p>}
        {state === "ended" && <p>This session has ended and its data is deleted.</p>}
        {state === "collecting" && <p data-testid="still-collecting">Still collecting. Stop collecting on the projector first.</p>}

        {state === "ready" && data && !result && (
          <section className="space-y-5 rounded-[var(--radius-card)] bg-surface p-6 elevated" data-testid="unseal">
            <p>
              Locked until <strong>{sealedDate(data.unsealAfter)}</strong>. Two keys open it.
            </p>
            <ul className="space-y-1 text-fg-muted" data-testid="share-status">
              <li>{hostShare ? "✓ Your key is on this device." : "✗ Your key isn't on this device. Paste it from your backup."}</li>
              <li>
                {data.serverShare
                  ? "✓ HushRound's key is ready (the date has passed)."
                  : `✗ HushRound's key is ready on ${sealedDate(data.unsealAfter)}.`}
              </li>
            </ul>
            {shares.length < 2 && (
              <label className="block">
                <span className="block font-medium">{hostShare ? "Your class rep's key (to open early)" : "Another key"}</span>
                <textarea
                  value={pasted}
                  onChange={(e) => setPasted(e.target.value)}
                  rows={2}
                  placeholder="hr1-…"
                  className="mt-1 w-full rounded-[var(--radius-input)] border border-line-strong bg-surface p-3 font-mono"
                  data-testid="paste-share"
                />
              </label>
            )}
            {error && (
              <p role="alert" className="text-tag-concern">
                {error}
              </p>
            )}
            <PrimaryButton onClick={open} disabled={busy || shares.length < 2} data-testid="unseal-button">
              <LockOpen aria-hidden className="size-4" /> {busy ? "Opening…" : "Open results"}
            </PrimaryButton>
            <p className="text-sm text-fg-muted">Deleted 7 days after you open it.</p>
          </section>
        )}

        {data && result && (
          <>
            <SealedResultsView prompt={data.prompt} k={data.k} result={result} />
            <SecondaryButton onClick={exportPdf} data-testid="sealed-export">
              <Download aria-hidden className="size-4" /> Export PDF
            </SecondaryButton>
          </>
        )}
      </main>
    </ThemeRoot>
  );
}
