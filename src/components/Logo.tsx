/**
 * The HushRound mark: a round (the class) with an H seen through it (the
 * writer is there but unseen), crossed by an amber wave (the voice, which
 * belongs to neither side). Self-hosted SVG: no third-party request.
 */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden focusable="false">
      <circle cx="32" cy="32" r="31" fill="#0B1430" />
      <rect x="19" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <rect x="37" y="15" width="8" height="34" rx="4" fill="#FFFFFF" />
      <path d="M19.5 34 C23.5 37.5 27.5 36.5 32 32 C36.5 27.5 40.5 26.5 44.5 30" fill="none" stroke="#F5B544" strokeWidth="5" strokeLinecap="round" />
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
