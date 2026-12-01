"use client";

/**
 * Student phone (Night theme): S10 Ask + S11 Vote.
 *
 * - The draft lives only in page memory (§10.9 rule 4), never in storage.
 * - Every phone sees the same list of questions and the same screens, whether
 *   or not it asked anything (§10.9 rule 7).
 */
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import { HomeLink, JoinedCounter, Starfield, ThemeRoot } from "@/components/ui";
import { Wordmark } from "@/components/Logo";
import { GateStudent } from "@/components/gate";
import { api } from "@/lib/client/api";
import { usePoll, useServerNow } from "@/lib/client/hooks";
import { deviceTokenStore } from "@/lib/client/storage";
import type { StudentView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";

export default function StudentRoom({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const tokenRef = useRef<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "no-token" | "ended">("loading");
  const [view, setView] = useState<StudentView | null>(null);
  const [offset, setOffset] = useState(0);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    tokenRef.current = deviceTokenStore.get(id);
    setStatus(tokenRef.current ? "ok" : "no-token");
  }, [id]);

  const headers = () => ({ "x-device-token": tokenRef.current ?? "" });

  const refresh = useCallback(async () => {
    if (!tokenRef.current) return;
    const res = await api<StudentView>(`/api/sessions/${id}/student`, { headers: headers() });
    if (res.ok) {
      setView(res.data);
      setOffset(res.data.now - Date.now());
      setOffline(false);
    } else if (res.status === 404) {
      deviceTokenStore.clear(id);
      setStatus("ended");
    } else if (res.status === 403) {
      setStatus("no-token");
    } else if (res.offline) {
      setOffline(true);
    }
  }, [id]);

  usePoll(refresh, CONFIG.pollMs, status === "ok");
  const now = useServerNow(offset);

  if (status === "no-token" || status === "ended") {
    return (
      <Shell>
        <div className="space-y-3 text-center" data-testid={status === "ended" ? "session-ended" : "not-joined"}>
          <h1 className="font-heading text-3xl font-bold">{status === "ended" ? "This session has ended" : "You're not in this session"}</h1>
          <p className="text-fg-muted">
            {status === "ended" ? "Everything from it has been deleted." : "Scan the QR code on the screen to join."}
          </p>
          {status === "no-token" && (
            <Link href="/join" className="block font-semibold text-accent-text underline">
              Type a code instead
            </Link>
          )}
          <HomeLink className="mt-4" />
        </div>
      </Shell>
    );
  }
  if (!view) {
    return (
      <Shell>
        <p className="text-center text-fg-muted">{offline ? "You're offline. Retrying…" : "Loading…"}</p>
      </Shell>
    );
  }

  const header = (
    <div className="flex flex-col items-start gap-2">
      <Wordmark size={30} />
      <div className="flex items-center gap-2 text-sm text-fg-muted" data-testid="youre-in">
        <span className="font-medium text-fg">You&apos;re in</span>
        <JoinedCounter joined={view.joined} />
      </div>
      {offline && (
        <p className="flex items-center gap-2 text-sm text-accent-text" role="status">
          <WifiOff aria-hidden className="size-4" /> You&apos;re offline. We&apos;ll retry automatically.
        </p>
      )}
    </div>
  );

  return (
    <Shell header={header}>
      <GateStudent id={id} view={view} headers={headers} now={now} />
    </Shell>
  );
}

function Shell({ header, children }: { header?: React.ReactNode; children: React.ReactNode }) {
  return (
    <ThemeRoot theme="night" className="relative">
      <Starfield />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col gap-6 px-4 py-6">
        {header}
        <div className="flex flex-1 flex-col justify-center">{children}</div>
      </main>
    </ThemeRoot>
  );
}
