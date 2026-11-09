"use client";

/** Landing page of the QR code: check the code, pass the bot check, get a device token. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Starfield, ThemeRoot, TrustLine } from "@/components/ui";
import { api } from "@/lib/client/api";
import { botCheck } from "@/lib/client/pow";
import { deviceTokenStore } from "@/lib/client/storage";

export default function JoinLanding({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const [state, setState] = useState<"checking" | "joining" | "expired" | "error">("checking");

  useEffect(() => {
    let alive = true;
    (async () => {
      const check = await api<{ valid: boolean; sessionId?: string }>(`/api/join?code=${encodeURIComponent(code)}`);
      if (!alive) return;
      if (!check.ok) return setState("error");
      if (!check.data.valid || !check.data.sessionId) return setState("expired");
      const sessionId = check.data.sessionId;
      // Already joined this session on this device (e.g. scanned twice)? Reuse the token.
      const existing = deviceTokenStore.get(sessionId);
      if (existing) {
        const ok = await api(`/api/sessions/${sessionId}/student`, { headers: { "x-device-token": existing } });
        if (ok.ok) return router.replace(`/r/${sessionId}`);
        deviceTokenStore.clear(sessionId);
      }
      setState("joining");
      const solved = await botCheck("join");
      if (!alive) return;
      if (!solved) return setState("error");
      const res = await api<{ sessionId: string; token: string }>("/api/join", { method: "POST", body: { code, ...solved } });
      if (!alive) return;
      if (!res.ok) return setState(res.status === 404 ? "expired" : "error");
      deviceTokenStore.set(res.data.sessionId, res.data.token);
      router.replace(`/r/${res.data.sessionId}`);
    })();
    return () => {
      alive = false;
    };
  }, [code, router]);

  return (
    <ThemeRoot theme="night" className="relative">
      <Starfield />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 text-center">
        <div className="mx-auto">
          <TrustLine />
        </div>
        {state === "expired" ? (
          <>
            <h1 className="font-heading text-3xl font-bold" data-testid="expired">
              This code has expired
            </h1>
            <p className="text-fg-muted">Codes change every 30 seconds. Scan the QR on the screen again, or type the code you see now.</p>
            <Link href="/join" className="font-semibold text-accent-text underline">
              Type a code
            </Link>
          </>
        ) : state === "error" ? (
          <>
            <h1 className="font-heading text-3xl font-bold">Couldn&apos;t join</h1>
            <p className="text-fg-muted">Check your connection and scan the QR again.</p>
          </>
        ) : (
          <>
            <h1 className="font-heading text-3xl font-bold">Joining…</h1>
            <p className="text-fg-muted">Your name is never asked.</p>
          </>
        )}
      </main>
    </ThemeRoot>
  );
}
