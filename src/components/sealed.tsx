"use client";

/** Phase 3 Sealed-mode pieces (F16, F17): projector board, host-menu shares, results. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Copy, Download, Eye, KeyRound, Lock, LockOpen } from "lucide-react";
import QRCode from "qrcode";
import { JoinedCounter, NoiseNote, PrimaryButton, QRPanel, SEALED_TRUST_LINE, SecondaryButton, TagChip, TrustLine } from "@/components/ui";
import type { OpenedSealed } from "@/lib/client/sealed";
import { hostShareStore, pendingRepShareStore } from "@/lib/client/storage";
import type { HostView } from "@/lib/client/types";

export const sealedDate = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The rule students see when they join (§8.6). */
export function sealedRule(unsealAfter: number): string {
  return `Sealed until ${sealedDate(unsealAfter)}. Can't be opened early without your class rep.`;
}

// ---------------------------------------------------------------- projector

export function SealedBoard({ view, joinUrl, corner }: { view: HostView; joinUrl: string; corner: React.ReactNode }) {
  const s = view.sealed!;
  if (!s.collecting) {
    return (
      <main className="space-y-10 px-10 py-8" data-testid="sealed-closed">
        <div className="flex items-center justify-between">
          <TrustLine large text={SEALED_TRUST_LINE} />
          {corner}
        </div>
        <section className="mx-auto max-w-4xl space-y-6 rounded-[var(--radius-card)] bg-surface p-12 text-center elevated">
          <Lock aria-hidden className="mx-auto size-16 text-accent-text" />
          <h1 className="font-heading text-[64px] font-bold leading-tight">Sealed</h1>
          <p className="text-[32px] text-fg-muted">
            Collection has closed. The feedback opens on {sealedDate(s.unsealAfter)}, or earlier only if you and your class rep both
            agree.
          </p>
          <Link
            href={`/sealed/${view.sessionId}`}
            className="inline-flex min-h-14 items-center gap-2 rounded-full bg-accent px-8 font-heading text-lg font-semibold text-on-accent"
            data-testid="open-results-link"
          >
            <LockOpen aria-hidden className="size-5" /> Open results (on your own device)
          </Link>
        </section>
      </main>
    );
  }
  return (
    <main className="grid min-h-dvh grid-cols-1 gap-8 p-8 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]" data-testid="projector">
      <QRPanel url={joinUrl} code={view.joinCode} />
      <section className="flex flex-col justify-between gap-8">
        <div className="flex items-start justify-between gap-4">
          <p className="text-2xl font-semibold text-fg-muted">Sealed course feedback</p>
          {corner}
        </div>
        <h1 className="font-heading text-[64px] font-bold leading-tight">{view.settings.prompt ?? "How was this course?"}</h1>
        <p className="flex items-start gap-3 text-[32px]" data-testid="sealed-rule">
          <Lock aria-hidden className="mt-2 size-8 shrink-0 text-accent-text" />
          {sealedRule(s.unsealAfter)}
        </p>
        <div className="flex flex-wrap items-center gap-10">
          <JoinedCounter joined={view.joined} large />
        </div>
        <TrustLine large text={SEALED_TRUST_LINE} />
      </section>
    </main>
  );
}

// ---------------------------------------------------------------- host menu (H7)

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Share codes are long; show them in groups so they can be read aloud or typed. */
export const groupCode = (code: string) => code.replace(/(.{5})/g, "$1 ").trim();

export function SealedShares({ view }: { view: HostView }) {
  const id = view.sessionId;
  const [hostShare, setHostShare] = useState<string | null>(null);
  const [repShare, setRepShare] = useState<string | null>(null);
  const [showMine, setShowMine] = useState(false);
  const [repQr, setRepQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setHostShare(hostShareStore.get(id));
    setRepShare(pendingRepShareStore.get(id));
  }, [id]);

  const repUrl = repShare && typeof window !== "undefined" ? `${window.location.origin}/rep/${id}#s=${repShare}&d=${view.sealed!.unsealAfter}` : null;

  return (
    <section className="space-y-4 rounded-[var(--radius-card)] bg-surface p-5 elevated" data-testid="sealed-shares">
      <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
        <KeyRound aria-hidden className="size-5" /> Sealed-mode key shares
      </h2>
      <p className="text-sm text-fg-muted">
        The results open with any two of three shares: yours, your class rep&apos;s, and HushRound&apos;s (released on{" "}
        {sealedDate(view.sealed!.unsealAfter)}). HushRound never sees yours or your rep&apos;s.
      </p>

      <div className="space-y-2 rounded-lg border border-line p-3">
        <p className="font-medium">1 · Class rep&apos;s share (one time)</p>
        {repShare && repUrl ? (
          repQr ? (
            <>
              <div
                className="aspect-square w-56 rounded-lg bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
                role="img"
                aria-label="One-time QR code for the class rep"
                data-testid="rep-qr"
                data-url={repUrl}
                dangerouslySetInnerHTML={{ __html: repQr }}
              />
              <p className="text-sm text-fg-muted">Your class rep scans this with their own phone. Then tap Done: this device forgets it.</p>
              <PrimaryButton
                onClick={() => {
                  pendingRepShareStore.clear(id);
                  setRepShare(null);
                  setRepQr(null);
                }}
                data-testid="rep-handed-over"
              >
                <Check aria-hidden className="size-4" /> Done, my rep has it
              </PrimaryButton>
            </>
          ) : (
            <SecondaryButton
              onClick={async () => setRepQr(await QRCode.toString(repUrl, { type: "svg", margin: 1, color: { dark: "#0B1430", light: "#FFFFFF" } }))}
              data-testid="show-rep-qr"
            >
              <Eye aria-hidden className="size-4" /> Show the class rep&apos;s QR
            </SecondaryButton>
          )
        ) : (
          <p className="text-sm text-fg-muted" data-testid="rep-share-gone">
            Handed over (or not on this device). This device no longer has it.
          </p>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-line p-3">
        <p className="font-medium">2 · Your share</p>
        {hostShare ? (
          <>
            <p className="text-sm text-fg-muted">Saved in this browser. Keep a backup somewhere safe: without it you need your rep and the date.</p>
            {showMine && (
              <code className="block break-all rounded-lg bg-raised p-3 text-sm" data-testid="host-share">
                {groupCode(hostShare)}
              </code>
            )}
            <div className="flex flex-wrap gap-2">
              <SecondaryButton onClick={() => setShowMine(!showMine)}>
                <Eye aria-hidden className="size-4" /> {showMine ? "Hide" : "Show"}
              </SecondaryButton>
              <SecondaryButton onClick={async () => setCopied(await copy(hostShare))}>
                <Copy aria-hidden className="size-4" /> {copied ? "Copied" : "Copy"}
              </SecondaryButton>
              <SecondaryButton onClick={() => download(`hushround-share-${id}.txt`, `HushRound sealed session ${id}\nYour key share:\n${hostShare}\n`)}>
                <Download aria-hidden className="size-4" /> Download backup
              </SecondaryButton>
            </div>
          </>
        ) : (
          <p className="text-sm text-fg-muted">Not on this device. Paste it from your backup when you open the results.</p>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- results

const SEALED_LABELS: Record<string, string> = { teaching: "Teaching", materials: "Materials", pace: "Pace", overall: "Overall" };

export function SealedResultsView({ prompt, k, result }: { prompt: string | null; k: number; result: OpenedSealed }) {
  return (
    <div className="space-y-8" data-testid="sealed-results">
      <section className="space-y-4">
        <h2 className="font-heading text-2xl font-bold">Course ratings</h2>
        {result.ratingsStatus === "ok" && result.averages ? (
          <>
            <ul className="grid gap-4 sm:grid-cols-2">
              {Object.entries(result.averages).map(([name, v]) => (
                <li key={name} className="rounded-[var(--radius-card)] bg-surface p-5 elevated" data-testid={`avg-${name}`}>
                  <p className="text-fg-muted">{SEALED_LABELS[name] ?? name}</p>
                  <p className="font-heading text-5xl font-bold tabular">{v.display}</p>
                  <p className="text-sm text-fg-muted">out of 5</p>
                </li>
              ))}
            </ul>
            <p className="text-sm text-fg-muted">
              From {result.ratingCount?.display ?? "a few"} ratings. Each total was added up while still encrypted, and noise was added
              before you could decrypt it.
            </p>
            <NoiseNote />
          </>
        ) : (
          <p className="text-fg-muted" data-testid="ratings-status">
            {result.ratingsStatus === "below_k"
              ? `Fewer than ${k} ratings, so no averages are shown.`
              : result.ratingsStatus === "frozen"
                ? "The privacy budget was used up, so no averages were released."
                : "The rating totals failed the sanity check (a total no honest class could produce), so they were discarded."}
          </p>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-heading text-2xl font-bold">{prompt ?? "Comments"}</h2>
        {result.comments ? (
          <ul className="grid gap-4 lg:grid-cols-2">
            {result.comments.map((c, i) => (
              <li key={i} className="rounded-[var(--radius-card)] bg-surface p-5 elevated" data-testid="sealed-comment">
                <ul className="space-y-1">
                  {c.bullets.map((b, j) => (
                    <li key={j} className="text-lg">
                      {b}
                    </li>
                  ))}
                </ul>
                <div className="mt-3">
                  <TagChip tag={c.tag} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-muted" data-testid="sealed-below-k">
            Not enough responses to protect anonymity. Nothing is shown.
          </p>
        )}
        {result.droppedSome && <p className="text-sm text-fg-muted">Some messages failed the signature check and were left out.</p>}
      </section>
    </div>
  );
}
