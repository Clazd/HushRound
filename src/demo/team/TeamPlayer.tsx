"use client";

/**
 * The long team walkthrough in the page (/how/team): the Remotion Player with
 * sound, and one button per chapter that jumps there and lights up as it plays.
 */
import { Player, type PlayerRef } from "@remotion/player";
import { Play, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { TeamDemo } from "./TeamDemo";
import { FPS, HEIGHT, TEAM_DURATION, TEAM_TIMELINE, teamChapterAt, WIDTH } from "./timeline";

const SECONDS = Math.floor(TEAM_DURATION / FPS);
const length = `${Math.floor(SECONDS / 60)}:${String(SECONDS % 60).padStart(2, "0")}`;

export default function TeamPlayer() {
  const player = useRef<PlayerRef>(null);
  const [frame, setFrame] = useState(0);
  const [joinUrl, setJoinUrl] = useState("https://example.invalid/join");

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/join`);
  }, []);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const update = (e: { detail: { frame: number } }) => setFrame(e.detail.frame);
    p.addEventListener("frameupdate", update);
    p.addEventListener("seeked", update);
    return () => {
      p.removeEventListener("frameupdate", update);
      p.removeEventListener("seeked", update);
    };
  }, []);

  function seek(to: number) {
    const p = player.current;
    if (!p) return;
    p.seekTo(to);
    p.play();
  }

  const current = teamChapterAt(frame);
  return (
    <div data-testid="team-demo">
      <div className="overflow-hidden rounded-[var(--radius-card)] border-2 border-line bg-bg">
        <Player
          ref={player}
          component={TeamDemo}
          inputProps={{ joinUrl, course: true }}
          durationInFrames={TEAM_DURATION}
          fps={FPS}
          compositionWidth={WIDTH}
          compositionHeight={HEIGHT}
          controls
          clickToPlay
          doubleClickToFullscreen
          allowFullscreen
          showVolumeControls
          acknowledgeRemotionLicense
          renderPoster={({ isBuffering }) =>
            frame === 0 && !isBuffering ? (
              <div
                data-theme="night"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-fg sm:gap-6"
                style={{ background: "radial-gradient(circle at 30% 30%, rgba(245,181,68,.18), transparent 45%), #070D22" }}
              >
                <LogoMark className="size-12 sm:size-24" />
                <p className="font-heading text-xl font-extrabold sm:text-5xl">HamsRound, the full walkthrough</p>
                <p className="hidden text-xl text-fg-muted sm:block">For the team: every step, the privacy technique behind it, and the code.</p>
                <span className="inline-flex items-center gap-2 rounded-[var(--radius-button)] bg-accent px-3 py-2 font-heading text-sm font-bold text-on-accent sm:px-6 sm:py-3 sm:text-lg">
                  <Play aria-hidden className="size-4 sm:size-5" /> Play
                  <span className="inline-flex items-center gap-1 font-normal">
                    ({length}, <Volume2 aria-hidden className="size-4" /> with sound)
                  </span>
                </span>
              </div>
            ) : null
          }
          showPosterWhenPaused
          style={{ width: "100%", aspectRatio: `${WIDTH} / ${HEIGHT}` }}
        />
      </div>
      <nav aria-label="Walkthrough chapters" className="mt-4 flex flex-wrap gap-2">
        {TEAM_TIMELINE.filter((c) => c.id !== "end").map((c, i) => (
          <button
            key={c.id}
            type="button"
            onClick={() => seek(c.from)}
            aria-current={current.id === c.id ? "step" : undefined}
            className={`min-h-11 rounded-[var(--radius-button)] border-2 px-4 font-semibold ${
              current.id === c.id ? "border-accent bg-accent text-on-accent" : "border-line-strong hover:bg-raised"
            }`}
            data-testid={`team-chapter-${c.id}`}
          >
            {i + 1}. {c.title}
          </button>
        ))}
      </nav>
    </div>
  );
}
