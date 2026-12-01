"use client";

/** Landing page of the QR code: check the code, pass the bot check, get a device token. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { HomeLink, Starfield, ThemeRoot } from "@/components/ui";
import { LogoMark } from "@/components/Logo";
import { api } from "@/lib/client/api";
import { botCheck } from "@/lib/client/pow";
import { deviceTokenStore, joinCodeStore } from "@/lib/client/storage";

export default function JoinLanding({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const [state, setState] = useState<"checking" | "joining" | "expired" | "closed" | "error">("checking");

  useEffect(() => {
    let alive = true;
    (async () => {
      const check = await api<{ valid: boolean; sessionId?: string; closed?: boolean }>(`/api/join?code=${encodeURIComponent(code)}`);
      if (!alive) return;
      if (!check.ok) return setState("error");
      // An old code this phone already used: go straight back to the same session.
      const known = joinCodeStore.get(code);
      const sessionId = check.data.valid && check.data.sessionId ? check.data.sessionId : known;
      if (!sessionId) return setState(check.data.closed ? "closed" : "expired");
      joinCodeStore.set(code, sessionId);
      // Already joined this session on this device (e.g. scanned twice)? Reuse the token.
      const existing = deviceTokenStore.get(sessionId);
      if (existing) {
        const ok = await api(`/api/sessions/${sessionId}/student`, { headers: { "x-device-token": existing } });
        if (ok.ok) return router.replace(`/r/${sessionId}`);
        deviceTokenStore.clear(sessionId);
      }
      if (!check.data.valid) return setState(check.data.closed ? "closed" : "expired");
      setState("joining");
      const solved = await botCheck("join");
      if (!alive) return;
      if (!solved) return setState("error");
      const res = await api<{ sessionId: string; token: string }>("/api/join", { method: "POST", body: { code, ...solved } });
      if (!alive) return;
      if (!res.ok) return setState(res.status === 404 ? "expired" : res.status === 403 && res.error.startsWith("Joining is closed") ? "closed" : "error");
      deviceTokenStore.set(res.data.sessionId, res.data.token);
      joinCodeStore.set(code, res.data.sessionId);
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
        <LogoMark size={120} animated className="mx-auto" />
        {state === "expired" ? (
          <>
            <h1 className="font-heading text-3xl font-bold" data-testid="expired">
              This code has expired
            </h1>
            <p className="text-fg-muted">Codes change every 30 seconds. Scan the QR on the screen again, or type the code you see now.</p>
            <Link href="/join" className="font-semibold text-accent-text underline">
              Type a code
            </Link>
            <HomeLink className="mx-auto" />
          </>
        ) : state === "closed" ? (
          <>
            <h1 className="font-heading text-3xl font-bold" data-testid="join-closed">
              Joining is closed
            </h1>
            <p className="text-fg-muted">The professor has closed joining for this session.</p>
            <HomeLink className="mx-auto" />
          </>
        ) : state === "error" ? (
          <>
            <h1 className="font-heading text-3xl font-bold">Couldn&apos;t join</h1>
            <p className="text-fg-muted">Check your connection and scan the QR again.</p>
            <HomeLink className="mx-auto" />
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
