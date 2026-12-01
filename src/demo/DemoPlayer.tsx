"use client";

/**
 * The demo in the page: the Remotion Player plus chapter buttons that jump to
 * a chapter and light up as it plays. Never autoplays. It has a voice-over,
 * but starts muted: the viewer turns it on with the speaker button.
 */
import { Player, type PlayerRef } from "@remotion/player";
import { Play, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { HowItWorks } from "./HowItWorks";
import { chapterAt, DURATION, FPS, HEIGHT, TIMELINE, WIDTH } from "./timeline";

export interface DemoPlayerProps {
  /** Course view: a technique label under each caption. */
  course?: boolean;
  /**
   * "chapters": one button per chapter (the /how page).
   * "none": no buttons; the parent drives it through `onFrame` and `seekRef`.
   */
  buttons?: "chapters" | "none";
  onFrame?: (frame: number) => void;
  /** Lets the parent jump to a frame (the home page's step cards). */
  seekRef?: React.RefObject<((frame: number) => void) | null>;
  className?: string;
}

export default function DemoPlayer({ course = false, buttons = "chapters", onFrame, seekRef, className = "" }: DemoPlayerProps) {
  const player = useRef<PlayerRef>(null);
  const [frame, setFrame] = useState(0);
  const [joinUrl, setJoinUrl] = useState("https://example.invalid/join");

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/join`);
  }, []);

  useEffect(() => {
    const p = player.current;
    if (!p) return;
    const update = (e: { detail: { frame: number } }) => {
      setFrame(e.detail.frame);
      onFrame?.(e.detail.frame);
    };
    p.addEventListener("frameupdate", update);
    p.addEventListener("seeked", update);
    return () => {
      p.removeEventListener("frameupdate", update);
      p.removeEventListener("seeked", update);
    };
  }, [onFrame]);

  function seek(to: number) {
    const p = player.current;
    if (!p) return;
    p.seekTo(to);
    p.play();
  }

  useEffect(() => {
    if (!seekRef) return;
    seekRef.current = seek;
    return () => {
      seekRef.current = null;
    };
  });

  const current = chapterAt(frame);
  return (
    <div className={className} data-testid="demo">
      <div className="overflow-hidden rounded-[var(--radius-card)] border-2 border-line bg-bg">
        <Player
          ref={player}
          component={HowItWorks}
          inputProps={{ joinUrl, course }}
          durationInFrames={DURATION}
          fps={FPS}
          compositionWidth={WIDTH}
          compositionHeight={HEIGHT}
          controls
          clickToPlay
          doubleClickToFullscreen
          allowFullscreen
          showVolumeControls
          initiallyMuted
          acknowledgeRemotionLicense
          renderPoster={({ isBuffering }) =>
            frame === 0 && !isBuffering ? (
              <div
                data-theme="night"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-fg sm:gap-6"
                style={{ background: "radial-gradient(circle at 30% 30%, rgba(245,181,68,.18), transparent 45%), #070D22" }}
              >
                <LogoMark className="size-12 sm:size-24" />
                <p className="font-heading text-xl font-extrabold sm:text-5xl">How HamsRound works</p>
                <span className="inline-flex items-center gap-2 rounded-[var(--radius-button)] bg-accent px-3 py-2 font-heading text-sm font-bold text-on-accent sm:px-6 sm:py-3 sm:text-lg">
                  <Play aria-hidden className="size-4 sm:size-5" /> Play the demo
                  <span className="hidden items-center gap-1 font-normal sm:inline-flex">
                    ({Math.floor(DURATION / FPS / 60)}:{String(Math.round(DURATION / FPS) % 60).padStart(2, "0")}, <VolumeX aria-hidden className="size-4" /> sound off)
                  </span>
                </span>
              </div>
            ) : null
          }
          showPosterWhenPaused
          style={{ width: "100%", aspectRatio: `${WIDTH} / ${HEIGHT}` }}
        />
      </div>
      {buttons === "chapters" && (
        <nav aria-label="Demo chapters" className="mt-4 flex flex-wrap gap-2">
          {TIMELINE.filter((c) => c.id !== "end").map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => seek(c.from)}
              aria-current={current.id === c.id ? "step" : undefined}
              className={`min-h-11 rounded-[var(--radius-button)] border-2 px-4 font-semibold ${
                current.id === c.id ? "border-accent bg-accent text-on-accent" : "border-line-strong hover:bg-raised"
              }`}
              data-testid={`chapter-${c.id}`}
            >
              {i + 1}. {c.title}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
