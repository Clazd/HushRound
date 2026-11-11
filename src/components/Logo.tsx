/**
 * The HushRound mark: a round (the class) with an H seen through it (two
 * people, both unseen), joined by an amber wave that starts strong and fades
 * (a voice, softened, "hushed", on its way across). Self-hosted SVG: no
 * third-party request.
 */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden focusable="false">
      <circle cx="32" cy="32" r="31" fill="#0B1430" />
      <rect x="19" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <rect x="37" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <path d="M18.5 32 C20.5 24.5 24 24.5 26 32 C28 38 31 38 33 32 C34.5 28.5 36.5 28.5 38 32 C39.5 34 42 34 45.5 32" fill="none" stroke="#F5B544" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-heading font-bold" style={{ fontSize: size * 0.75 }}>
      <LogoMark size={size} />
      HushRound
    </span>
  );
}
