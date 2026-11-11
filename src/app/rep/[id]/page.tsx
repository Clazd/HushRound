"use client";

/**
 * The class rep's page (F16). The share arrives in the URL fragment, which
 * browsers never send to a server, and is kept only on this phone. This page
 * makes no request to HushRound at all.
 */
import { use, useEffect, useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { SecondaryButton, Starfield, ThemeRoot } from "@/components/ui";
import { groupCode, sealedDate } from "@/components/sealed";
import { repShareStore } from "@/lib/client/storage";
import { decodeShare } from "@/lib/crypto/sealed";

type Saved = { share: string; unsealAfter: number | null };

export default function RepShare({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const share = hash.get("s");
    if (share && decodeShare(share)) {
      const d = Number(hash.get("d"));
      repShareStore.set(id, JSON.stringify({ share, unsealAfter: Number.isFinite(d) && d > 0 ? d : null }));
      history.replaceState(null, "", window.location.pathname);
    }
    try {
      const raw = repShareStore.get(id);
      setSaved(raw ? (JSON.parse(raw) as Saved) : null);
    } catch {
      setSaved(null);
    }
    setReady(true);
  }, [id]);

  return (
    <ThemeRoot theme="night" className="relative">
      <Starfield />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-6">
        {!ready ? null : saved ? (
          <section className="space-y-5" data-testid="rep-saved">
            <KeyRound aria-hidden className="size-10 text-accent-text" />
            <h1 className="font-heading text-3xl font-bold">You hold the class rep&apos;s key share</h1>
            <p className="text-fg-muted">
              It is saved on this phone only. HushRound never received it. The feedback is sealed
              {saved.unsealAfter ? ` until ${sealedDate(saved.unsealAfter)}` : " until grades are out"}. Your professor can open it earlier
              only if you agree and give them this code.
            </p>
            <code className="block break-all rounded-[var(--radius-card)] bg-surface p-4 font-mono text-lg" data-testid="rep-share-code">
              {groupCode(saved.share)}
            </code>
            <SecondaryButton
              full
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(saved.share);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              <Copy aria-hidden className="size-4" /> {copied ? "Copied" : "Copy code"}
            </SecondaryButton>
            <p className="text-sm text-fg-muted">Come back to this page on this phone to see the code again. Don&apos;t post it in a group chat.</p>
          </section>
        ) : (
          <section className="space-y-3 text-center" data-testid="rep-missing">
            <h1 className="font-heading text-3xl font-bold">No key share on this phone</h1>
            <p className="text-fg-muted">Scan the class rep QR on your professor&apos;s device.</p>
          </section>
        )}
      </main>
    </ThemeRoot>
  );
}
