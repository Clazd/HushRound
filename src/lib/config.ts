/**
 * Defaults from the plan. Anything the host can change lives in
 * SessionSettings; everything else is fixed here.
 */
function intEnv(name: string, fallback: number): number {
  const v = process.env[name];
  const n = v ? Number.parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

export const CONFIG = {
  /** §7 Auto-expiry: all session data expires 24 h after creation. */
  sessionTtlSec: 24 * 60 * 60,
  /** §7 Join: rotating code, changes every ~30 s. */
  joinCodeWindowSec: 30,
  joinCodeLength: 6,
  /** After the writing timer ends, everyone gets this long to tap "I'm done" (F3). */
  closingGraceSec: intEnv("HUSHROUND_GRACE_SEC", 20),
  /** Timer presets (H2). */
  timerPresetsSec: [120, 300, 600] as const,
  /** F6 k-threshold: default 5, host can raise it, never below 3. */
  defaultK: 5,
  minK: 3,
  maxK: 50,
  /** §4 Out of scope: classes under 5 get a warning. */
  minMeaningfulClassSize: 5,
  /** §8.5 budget (Standard). High privacy halves every value, including the cap. */
  epsilon: {
    /** Per round: the tag histogram. The weather is derived from it (post-processing, free). */
    tags: 0.5,
    /** Per round: Class Voice cluster counts (F7). */
    classVoice: 0.5,
    /** Per round: co-sign counts (F13), sensitivity 3. */
    cosign: 0.5,
    /** Per round, only when a context question is on: the safe breakdown (F14). */
    breakdown: 0.5,
    /** Per live release in central mode (F10). */
    liveRelease: 0.1,
    /** Per reported bit in local-DP mode (F11); a window reports two bits. */
    ldpBit: 0.5,
    /** Per rubric criterion in a presenter report (F12), sensitivity 4. */
    rubricCriterion: 0.5,
    /** Once per session: the "~N joined" counter (parallel composition over windows). */
    joined: 1.0,
    /** Hard cap per session. */
    cap: 5.0,
  },
  /**
   * "~N joined" is released over geometrically growing windows (20 s, 40 s,
   * 80 s, ...). Each device joins once, so it falls in exactly one window and
   * the whole series costs a single ε (parallel composition).
   */
  joinedWindows: { firstSec: 20, count: 9 },
  /** F7 Class Voice: minimum cluster size, and the class size under which only the summary is shown. */
  defaultKc: 3,
  summaryOnlyBelow: 15,
  /** F13 co-sign: window after the reveal, and statements per device. */
  cosignWindowSec: intEnv("HUSHROUND_COSIGN_SEC", 60),
  cosignMax: 3,
  /** F15 pool mix + F10 release cap + F11 local DP threshold. */
  live: { minTaps: 3, minIntervalSec: intEnv("HUSHROUND_LIVE_INTERVAL_SEC", 60), maxReleases: 10, ldpThreshold: 100 },
  /** F14 safe breakdown checks. */
  breakdown: { k: 5, l: 2, t: 0.25, maxOptions: 5 },
  /** F12 rubric criteria (scores clamped to 1–5). */
  rubric: ["clarity", "content", "slides", "delivery"] as const,
  /** Hard cap on AI calls per session, so abuse can only ever cost a little. */
  aiCallsPerSession: 600,
  /** F3 fixed-size final message. */
  finalPayloadBytes: 1536,
  /** F2 standard format. */
  format: { maxBullets: 3, targetWordsPerBullet: 20, hardWordsPerBullet: 25 },
  /** Max characters a student can type. */
  maxInputChars: 1000,
  /** AI calls a device may make per round (cost / abuse limit). */
  rewritesPerRound: 12,
  /** Bot check (proof of work) difficulty in leading zero bits. */
  powBits: {
    create: intEnv("HUSHROUND_POW_BITS_CREATE", 18),
    join: intEnv("HUSHROUND_POW_BITS_JOIN", 16),
  },
  powChallengeTtlSec: 120,
  /** Client polling interval (§11). */
  pollMs: 3000,
} as const;

export type PrivacyLevel = "standard" | "high";

export function epsilonScale(level: PrivacyLevel): number {
  return level === "high" ? 0.5 : 1;
}
