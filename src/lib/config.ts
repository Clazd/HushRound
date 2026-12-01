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
  /**
   * k: minimum number of voters. It is part of the noisy approval test (so the
   * decision stays ε-DP), and noisy counts below k are shown as "few".
   */
  k: 5,
  /**
   * Privacy loss (sequential composition: the ε values add up). Every approval
   * decision is ε-DP on its own. The session's total, 1.0 for "~N joined" +
   * 1.0 per approved question, is shown in the host menu. There is no cap per
   * session: the host could reset it by starting a new session, and a cap
   * across sessions would need linking students between sessions, which would
   * break unlinkability. Approved questions are shown without a number, so
   * nothing else is spent.
   */
  epsilon: {
    /** Class Gate (F21): one Sparse Vector run per approved question. */
    gateDecision: 1.0,
    /** Once per session: the "~N joined" counter (parallel composition over windows). */
    joined: 1.0,
  },
  /**
   * "~N joined" is released over geometrically growing windows (20 s, 40 s,
   * 80 s, ...). Each device joins once, so it falls in exactly one window and
   * the whole series costs a single ε (parallel composition).
   */
  joinedWindows: { firstSec: 20, count: 9 },
  /**
   * How questions leave the pool (lecture 13: threshold pool mix). The
   * professor starts each vote; the waiting questions go out together, in a
   * secret random order, and only if at least b are waiting. Each one is kept
   * back for the next vote with probability `keep` (at least b still go out),
   * so a question in a vote may have been written in an earlier round.
   * keep = 0.25 is chosen from this project's simulation (eval/results/mix-entropy.md,
   * "Choosing the keep-back"): in a normal class of 40 almost every vote then mixes
   * rounds (about 97%, vs about 60% with no keep-back) for 1–2 minutes more waiting;
   * higher values add little mixing, but more waiting and more questions never voted on.
   */
  mix: { b: 3, keep: 0.25 },
  /** F21 Class Gate (docs/features/class-gate.md). */
  gate: {
    /** Share of VOTERS that must agree by default (owner's decision 1 and 4). */
    questionTau: 0.5,
    /** What the host can choose: about half, or about a third (so a confused minority is heard). */
    agreeShares: [0.5, 0.3] as const,
    /**
     * Questions on the screen per round: the host's choice (default 5). If the
     * class approves more, a random set is shown and the rest wait for the next
     * round, so the screen stays easy to follow.
     */
    perRoundChoices: [3, 5, 8] as const,
    perRound: 5,
    /** How long a vote lasts unless the professor ends it early. */
    voteWindowSec: intEnv("HUSHROUND_GATE_VOTE_SEC", 90),
    /** Questions a device may add per round, and limits on what is waiting / in one vote. */
    asksPerRound: 2,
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
