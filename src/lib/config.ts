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
  /** How long a code keeps working after it leaves the screen. */
  joinCodeGraceSec: 120,
  joinCodeLength: 6,
  /** k-threshold: minimum voters per question. Default 5, host can raise it, never below 3. */
  defaultK: 5,
  minK: 3,
  maxK: 50,
  /** §4 Out of scope: classes under 5 get a warning. */
  minMeaningfulClassSize: 5,
  /** §8.5 budget (Standard). High privacy halves every value, including the cap. */
  epsilon: {
    /** Class Gate (F21): one Sparse Vector run per approved question (classes of 60+). */
    gateDecision: 0.5,
    /** Class Gate in classes under 60: twice the budget per decision, so decisions are reliable (owner's choice). */
    gateDecisionSmall: 1.0,
    /** Class Gate: the "~N% agree" of each approved question (agree and voters, half each). */
    gatePercent: 0.3,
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
  /** Live questions (F21): questions are released to the class in batches of at least 3, at most once per window. */
  live: { minTaps: 3, minIntervalSec: intEnv("HUSHROUND_LIVE_INTERVAL_SEC", 60) },
  /** F21 Class Gate (docs/features/class-gate.md). */
  gate: {
    /** Share of VOTERS that must agree by default (owner's decision 1 and 4). */
    questionTau: 0.5,
    /** What the host can choose: about half, or about a third (so a confused minority is heard). */
    agreeShares: [0.5, 0.3] as const,
    /** Threshold-or-timeout mix: fewer than 3 questions still go out once the pool has waited this long. */
    maxWaitSec: intEnv("HUSHROUND_GATE_MAX_WAIT_SEC", 120),
    /** Owner's decision 5 (option A): at most 5 approved questions per session, shown with "~N% agree". */
    maxApprovals: 5,
    /** Owner's decision 6: below this (noisy) joined count, decisions use gateDecisionSmall. */
    smallClassBelow: 60,
    /** How long a released question can be voted on. */
    voteWindowSec: intEnv("HUSHROUND_GATE_VOTE_SEC", 90),
    /** Questions a device may add per release window, and limits on what is waiting / open. */
    asksPerWindow: 2,
    maxPooled: 60,
    maxOpen: 12,
  },
  /** Hard cap on AI calls per session, so abuse can only ever cost a little. */
  aiCallsPerSession: 600,
  /** F2 standard format. */
  format: { maxBullets: 3, targetWordsPerBullet: 20, hardWordsPerBullet: 25 },
  /** Max characters a student can type. */
  maxInputChars: 1000,
  /** Privacy checks (AI calls) a device may make per session (cost / abuse limit). */
  rewritesPerDevice: 12,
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
