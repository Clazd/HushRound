"use client";

/**
 * H3 Projector: the join QR and the questions the class approved (Day theme, 16:9).
 *
 * Privacy rules (§10.9): the host key is only ever held in JS memory here and
 * never rendered; the screen only ever receives approved questions; every
 * number comes from the release pipeline.
 */
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { House, KeyRound, SkipForward, Trash2 } from "lucide-react";
import { ThemeRoot } from "@/components/ui";
import { GateBoard } from "@/components/gate";
import { api } from "@/lib/client/api";
import { usePoll } from "@/lib/client/hooks";
import { hostKeyStore } from "@/lib/client/storage";
import type { HostView } from "@/lib/client/types";
import { CONFIG } from "@/lib/config";

type Status = "loading" | "ok" | "no-key" | "forbidden" | "ended" | "deleted";

export default function Projector({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const keyRef = useRef<string | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [view, setView] = useState<HostView | null>(null);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    keyRef.current = hostKeyStore.get(id);
    setStatus(keyRef.current ? "ok" : "no-key");
  }, [id]);

  const authHeaders = () => ({ authorization: `Bearer ${keyRef.current ?? ""}` });

  const accept = useCallback((v: HostView) => {
    setView(v);
    setOffline(false);
  }, []);

  const refresh = useCallback(async () => {
    if (!keyRef.current) return;
    const res = await api<HostView>(`/api/sessions/${id}/host`, { headers: authHeaders() });
    if (res.ok) accept(res.data);
    else if (res.status === 404) setStatus((s) => (s === "deleted" ? s : "ended"));
    else if (res.status === 403) setStatus("forbidden");
    else if (res.offline) setOffline(true);
  }, [id, accept]);

  usePoll(refresh, CONFIG.pollMs, status === "ok");

  async function endSession() {
    setBusy(true);
    setError(null);
    const res = await api<HostView>(`/api/sessions/${id}/host`, { method: "POST", headers: authHeaders(), body: { action: "end" } });
    setBusy(false);
    if (res.ok) accept(res.data);
    else setError(res.error);
  }

  async function closeAndDelete() {
    const keep = view && view.gate.approved.length > 0 ? " To keep the approved questions, download them from the host menu first." : "";
    if (!window.confirm(`Close this session and delete everything now? This can't be undone.${keep}`)) return;
    const res = await api(`/api/sessions/${id}`, { method: "DELETE", headers: authHeaders() });
    if (res.ok) {
      hostKeyStore.clear(id);
      keyRef.current = null;
      setStatus("deleted");
    } else setError(res.error);
  }

  if (status !== "ok" && status !== "loading") return <ProjectorMessage status={status} />;
  if (!view) {
    return (
      <ThemeRoot theme="day" className="grid place-items-center">
        <p className="text-3xl text-fg-muted">{offline ? "Offline. Retrying…" : "Loading…"}</p>
      </ThemeRoot>
    );
  }

  const corner = (
    <HostCornerMenu
      canEnd={!view.gate.ended}
      busy={busy}
      onEnd={endSession}
      onHostMenu={() => window.open(`/host/${id}`, "hushround-host", "noopener,width=520,height=760")}
      onClose={closeAndDelete}
    />
  );
  const joinUrl = `${typeof window === "undefined" ? "" : window.location.origin}/j/${view.joinCode}`;
  return (
    <ThemeRoot theme="day">
      <GateBoard view={view} joinUrl={joinUrl} corner={corner} offline={offline} error={error} />
    </ThemeRoot>
  );
}

function HostCornerMenu(props: {
  canEnd: boolean;
  busy: boolean;
  onEnd: () => void;
  onHostMenu: () => void;
  onClose: () => void;
}) {
  // Always-visible controls: an icon and a short word each, instead of a hidden list.
  const btn =
    "inline-flex min-h-[max(2.75rem,5vmin)] items-center gap-2 rounded-[var(--radius-button)] border border-line bg-surface px-[max(1rem,1.6vmin)] text-[clamp(1rem,1.9vmin,1.35rem)] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-50";
  return (
    <nav className="flex flex-wrap items-center justify-end gap-2" aria-label="Host controls" data-testid="host-toolbar">
      {props.canEnd && (
        <button type="button" className={btn} onClick={props.onEnd} disabled={props.busy} data-testid="end-early">
          <SkipForward aria-hidden className="size-[1em]" /> End session
        </button>
      )}
      <button type="button" className={btn} onClick={props.onHostMenu} title="Opens on your own screen, not the projector" data-testid="open-host-menu">
        <KeyRound aria-hidden className="size-[1em]" /> Host menu
      </button>
      <button type="button" className={btn} onClick={props.onClose} data-testid="host-close">
        <Trash2 aria-hidden className="size-[1em]" /> Close
      </button>
      <Link href="/" className={btn} data-testid="home">
        <House aria-hidden className="size-[1em]" /> Home
      </Link>
    </nav>
  );
}

function ProjectorMessage({ status }: { status: Status }) {
  const text: Record<string, [string, string]> = {
    "no-key": ["This screen needs the host key", "Open the backup link from your host menu on this device."],
    forbidden: ["This host key doesn't match", "Open the backup link from your host menu on this device."],
    ended: ["This session has ended", "All of its data has been deleted."],
    deleted: ["Session closed and deleted", "Everything from this session is gone."],
  };
  const [title, sub] = text[status] ?? ["", ""];
  return (
    <ThemeRoot theme="day" className="grid place-items-center p-8 text-center">
      <div className="space-y-3">
        <h1 className="font-heading text-5xl font-bold">{title}</h1>
        <p className="text-2xl text-fg-muted">{sub}</p>
        <Link href="/" className="inline-block pt-4 text-xl font-semibold text-accent-text underline">
          Back to home
        </Link>
      </div>
    </ThemeRoot>
  );
}
