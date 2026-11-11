# HushRound

**Say it straight. Stay unseen.** Anonymous, account-free classroom feedback, where every privacy promise is backed by a technique from the course.

This repository contains **Phase 1 (MVP, SP0–SP4)**, **Phase 2 (Classroom-ready, SP5–SP8)** , **Phase 3 (Privacy Lab, SP9–SP14)** of the plan, and **SP15 Class Gate** from [`docs/features/class-gate.md`](docs/features/class-gate.md).

## Planning documents

- [`docs/hushround-plan.md`](docs/hushround-plan.md): the master plan (v3), exactly as written.
- [`docs/features/class-gate.md`](docs/features/class-gate.md): F21 *Class Gate*, peer-approved anonymous questions for live mode (built as SP15; see its "As built" section).

## Run it

```bash
npm install
cp .env.example .env.local   # optional: REDIS_URL, ANTHROPIC_API_KEY, HUSHROUND_SECRET
npm run dev                  # http://localhost:3000
```

- Without `REDIS_URL`, an in-memory store is used (fine for one dev server).
- The AI provider is chosen by environment variables (see `.env.example`):
  - `local`: rule-based rewriter, no network call. This is the default when no key is set.
  - `anthropic`: Claude, `claude-haiku-5-5` by default, with thinking off.
  - `openai-compatible`: any provider with an OpenAI-style `/chat/completions` endpoint. Set `HUSHROUND_AI_BASE_URL`, `HUSHROUND_AI_API_KEY` and `HUSHROUND_AI_MODEL`.
- In production, `HUSHROUND_SECRET` is required.

## Tests

```bash
npm test          # Vitest: logic, API route handlers, contrast, Redis store (if redis-server is installed)
npm run build && npm run e2e   # Playwright: full flows against the production build (starts Server A AND Server B)
npm run eval                   # §13 evaluation harness → eval/results/ (tables, CSV, SVG charts)
```

## What is in Phase 1

| Plan item | Where |
|---|---|
| SP0 design tokens (Night/Day), self-hosted fonts, §10.5 components, `/styleguide` | `src/design/tokens.ts`, `src/app/globals.css`, `src/components/` |
| SP1 sessions, host key, rotating join code + QR, device tokens, bot check, TTL, Close & delete, host menu | `src/lib/session/`, `src/app/api/`, `src/app/p/[id]`, `src/app/host/[id]` |
| SP2 write → privacy check (F2, F5) with flags and "Use generic version" | `src/lib/rewrite/`, `src/app/r/[id]` |
| SP3 timed mix (F1), "I'm done" with same-size dummies (F3), metadata-free pool (F4), k-threshold (F6) | `src/lib/session/service.ts`, `src/lib/mix/` |
| SP4 release pipeline (F8), DP counts + weather (F9), ε cap, reveal animation, results, browser PDF | `src/lib/privacy/`, `src/components/Reveal.tsx`, `src/lib/pdf/` |

## What is in Phase 2

| Plan item | Where |
|---|---|
| SP5 Class Voice (F7) and co-sign (F13) | `src/lib/voice/`, `finalizeTimed` / `releaseCosign` / `setCosign` in `src/lib/session/service.ts` |
| SP6 live signals: pool mix (F15), capped noisy releases (F10), local DP (F11) | `src/lib/session/live.ts`, `src/lib/privacy/rr.ts` |
| SP7 presentation rounds: rubric, DP averages (F12), one-time presenter reports | `finalizePresentation` / `claimReport`, `src/app/report/` |
| SP8 safe breakdowns: k, l-diversity, t-closeness (F14) | `src/lib/privacy/breakdown.ts` |

## What is in Phase 3

| Plan item | Where |
|---|---|
| SP9 Sealed sessions (F16): session key made in the host's browser, Shamir 2-of-3 (professor, class rep, server after the grades date), unseal flow, retention rule | `src/lib/crypto/sealed.ts`, `src/lib/session/sealed.ts`, `src/lib/client/sealed.ts`, `src/app/sealed/`, `src/app/rep/` |
| SP10 Encrypted tallies (F17): Paillier in the browser, homomorphic sum on the server, encrypted DP noise, decryption by the opener, sanity check | `src/lib/crypto/paillier.ts`, `stopSealed` in `src/lib/session/sealed.ts` |
| SP11 Two-server MPC (F18): additive shares mod 2^32, Server B as a separate service, a noisy sum per server | `src/lib/crypto/shares.ts`, `src/lib/mpc/`, `src/app/api/b/`, `src/middleware.ts` |
| SP12 Garbled-circuit alert (F19, **demo**): adder + comparator, oblivious transfer, yes/no only | `src/lib/crypto/garble.ts`, `src/lib/crypto/ot.ts`, `garbledAlert` in `src/lib/mpc/client.ts` |
| SP13 Section compare (F20): compare link, Diffie–Hellman PSI in both browsers, 5-item cap, PSI-cardinality option | `src/lib/crypto/psi.ts`, `src/lib/compare/`, `src/app/compare/` |
| SP14 Evaluation harness (§13): authorship test, DP error curves, mix entropy, k/l/t, HE vs MPC, GC and PSI | `eval/`, results in `eval/results/`, phone benchmark at `/lab` |

Crypto libraries: `shamir-secret-sharing` (independently audited), `paillier-bigint`, `@noble/curves` (ristretto255, X25519, Ed25519), `@noble/ciphers` (AES-GCM), `@noble/hashes`. The garbled circuit and the oblivious transfer are small hand-written modules, labelled **demo-only** in the code and in the UI.

## What is in SP15 (Class Gate, F21)

Live signals → **What students can do → Class Gate: ask and vote**.

| Spec item | Where |
|---|---|
| S10 Ask: privacy check ("What the class will see"), insult filter, then into a pool as `{bullets}` only | `src/app/api/sessions/[id]/gate/route.ts`, `src/lib/rewrite/abuse.ts` |
| Threshold pool mix: batches of at least 3, at most once a minute, a random part kept back | `releasePool` in `src/lib/session/gate.ts` |
| S11 Vote: Agree / Disagree / Skip, one changeable vote per device, same request size for every vote, the same list on every phone (authors included) | `vote` in `src/lib/session/gate.ts`, `src/components/gate.tsx` |
| Presets "The pace is too fast." / "I'm lost on the current part." (30% of voters) | `PRESETS` in `src/lib/session/gate.ts` |
| Approval: k voters (true count) + Sparse Vector Technique (AboveThreshold), one decision per item | `src/lib/privacy/svt.ts`, `decide` in `src/lib/session/gate.ts` |
| Projector: approved items only, with "~N% agree"; 5 per session (about 3 under 60 students) | `GateBoard` in `src/components/gate.tsx`, `releasePercent` in `src/lib/privacy/release.ts` |
| Deletion: a question and its votes when its window ends; votes on approval | `advanceGate` in `src/lib/session/gate.ts` |

### Running the two-server demo (F18, F19)

**Owner's decision (plan §16, items 3 and 6): real deployments use ONE server.** The two-server options appear in setup only when `HUSHROUND_SERVER_B_URL` and `HUSHROUND_AB_SECRET` are set. Two servers protect students from the operator too, but only when Server B is run by someone independent (for example university IT); run by the same person, they add nothing. They stay in the code for the course comparison and for a later partner.

Server B is a **second deployment of this same app** with its own secret and its own store:

```bash
# Server B (its own HUSHROUND_SECRET; its own REDIS_URL or none)
HUSHROUND_ROLE=b HUSHROUND_SECRET=<b-secret> HUSHROUND_AB_SECRET=<shared> npm start -- -p 3200
# Server A
HUSHROUND_SERVER_B_URL=http://localhost:3200 HUSHROUND_AB_SECRET=<shared> npm start
```

- With `HUSHROUND_ROLE=b` a process serves only `/api/b/*`; every other process never serves `/api/b/*`.
- `HUSHROUND_AB_SECRET` only authenticates A→B calls (HMAC with a timestamp). It opens no data.
- Then pick **Live signals → More options → How taps are counted**: "Two servers (demo)" or "Yes/no alert only (demo)".
- **Demo assumption (plan §8.8):** in a real deployment Server B is run by a different party (department IT, a student club). Running both yourself only shows the mechanism.

## Cost limits for the AI

- A device needs a valid join code and a solved proof of work before it can call the AI at all.
- Each device gets at most 12 privacy checks per round, and each session at most 600 AI calls in total.
- Input is capped at 1000 characters and output at 1000 tokens per privacy check.

## Privacy budget (ε) per session, Standard level

| Release | ε |
|---|---|
| "~N joined" (once) | 1.0 |
| Tag counts + weather, per timed round | 0.5 |
| Class Voice counts, per timed round (only if there are statements) | 0.5 |
| Co-sign counts, per timed round (sensitivity 3) | 0.5 |
| Safe breakdown, per timed round (only with a context question) | 0.5 |
| Live signals, per release (max 10) | 0.1 (strongest setting from the plan) |
| Live signals in local-DP mode, per window (2 bits × 0.5) | 1.0 |
| Rating averages, per presenter (4 criteria × 0.5) | 2.0 |
| Sealed session at close: noisy number of ratings + 4 criterion totals (1 × 0.5 + 4 × 0.5) | 2.5 |
| Two-server live signals or yes/no alert, per window (max 10) | 0.1 (each server also enforces its own cap) |
| Class Gate decision, per Sparse Vector run (= per approved question; failures cost nothing more) | 0.5 (1.0 under 60 students) |
| Class Gate "~N% agree", per approved question | 0.3 |
| **Cap** | **5.0** |

High privacy halves every value, including the cap.

What this means in practice:
- **Timed rounds:** two full rounds per session get fresh numbers; after that numbers show "—" (comments and Class Voice statements still appear).
- **Presentation rounds:** two presenters per session get rating averages; later presenters still get their comments, but no averages. Start a new session for the next presenters. Because every report spends from one shared budget, students stay protected even if presenters compare reports.

## Design decisions worth knowing

### Phase 3

- **The server never holds two shares.** The host's browser creates K, keeps the professor's share, shows the class rep's share once as a QR on the host's device (the share is in the URL fragment, which browsers never send), then forgets it. Only share 3 goes to the server, stored apart from the session document so no view can include it. It is handed only to the host, only from the grades date on.
- **Sealed comments are encrypted on the phone** (X25519 + AES-GCM to a key derived from K) and are the same size whether real or a dummy. Because the server can't read them at "I'm done", it signs each approved comment with Ed25519 during the privacy check, and the opener's browser drops anything unsigned.
- **The server keeps ONE running Paillier total, never individual encrypted ratings.** At close it adds encrypted discrete Laplace noise and deletes the exact total, so even the key holder can only decrypt noisy totals. A dummy encrypts zeros, so raters and non-raters look the same.
- **Sealed retention:** 60 days hard maximum from creation; once opened (server share released, or the early path reported), every key of the session is moved to opened + 7 days.
- **The privacy check runs before sealing**, so the AI provider sees the text (the student screen says so).
- **Two-server live counting:** every phone reports once per window at a random moment, tapped or not. Server B's share is encrypted to Server B and relayed by Server A, so phones only ever talk to our origin and B never learns which device sent what. B reports which shares it couldn't use, so one broken phone can't corrupt the count.
- **Each server adds its own full-ε noise** (instead of "half the noise each"): to Server A the total is "true + B's noise", to Server B "true + A's noise", so neither, even together with the host, learns an exact count. Server B also enforces once-per-window and its own ε cap without trusting A.
- **The alert circuit is 10 bits, not the plan's 8.** The circuit compares NOISY shares (ε 0.1, the owner's strongest live setting) plus an offset of 256, so negative noise never wraps around. The 8-bit circuit from §8.9 is built and tested exhaustively too; the product uses the same code with width 10.
- **The alert threshold** is a percent of the phones that reported in that window. Participation is not secret (every phone reports every window); which phones tapped is.
- **Section compare** hashes topics to ristretto255 with a per-comparison salt. The topic LIST is shared by design; each side's choices only ever leave the browser as blinded points. Count mode shuffles the re-blinded sets so only the number of shared topics is learned.
- **Evaluation finding that changed the product:** the k/l/t evaluation showed that checking k on the noisy group size alone let about 4% of 2–3-person groups into a breakdown. Breakdown groups now need a true size of at least k as well (like the comment k-threshold).

### SP15 Class Gate

- **The professor's screen only ever receives approved items.** Its API response has no field for open questions; a test walks it.
- **The percentage counts only students who voted** (owner's decision 1): Skip doesn't count, and neither do students who are watching the professor.
- **One decision per item**, at the end of its window. Checking the same item every minute would let a failing one pass by luck eventually; one decision makes that impossible. A Sparse Vector run is paid when it starts, so every "no" before a "yes" is already covered.
- **Owner's decisions 5 and 6:** at most 5 approvals per session with "~N% agree"; under 60 students joined (noisy count) each decision spends twice as much, so decisions are reliable at about 30 voters and about 3 questions fit.
- **Insults are rejected before any AI call** and again on the rewritten text; only the author's phone is told, nothing is stored.

### Simplified after a review of the real screens

- **The weather headline only appears when there are enough praise/concern comments for a class mood.** It used to say "not much praise or concern" when there were simply too few comments.
- **Only comment types with a real (noisy) number get a chip**; the rest are summed up as "too few to count", instead of a row of "few" chips.
- **Small classes with no shared point** get a clear explanation and what to change next time, instead of an empty page.
- **Presenter rating averages need at least 10 raters** (`HUSHROUND_MIN_RATERS`); below that the noise swamps the average, so none is shown and no ε is spent. Comments still go through.
- **The home page no longer links the benchmark or Section compare.** Both are demos for the report: `/lab` and `/compare` still work when opened directly. Section compare is the project's only use of private set intersection (Topic 07), so it stays in the code and tests.
- **The host menu shows the privacy budget as a percentage.**

### Plain language, fewer choices (owner's request)

- **No technical privacy words on screen** (ε, noise, budget, k, shares, encryption, PSI…). The screens say what happens in everyday words: "Numbers are approximate, to protect privacy", "Two keys open it", "Nothing else is shared". The technical detail lives in this README and the plan.
- **Live mode is Class Gate only ("Live questions").** The "I'm lost" / "Too fast" buttons and the two preset questions are gone: too general for a professor to act on. The tap engine (pool mix, local DP, two-server tally, garbled-circuit alert) stays in the code and its tests for the course report, and can be opened at `/new?mode=signals`; nothing links to it.
- **Shorter text everywhere:** setup descriptions, the student privacy note, the sealed-mode key screens and the compare page each say one thing once.

### Limits (stated honestly, §14)

- **Class Gate in very small classes** (under ~20 voters) is still noisy: a question that 20% agree with can pass in roughly one decision out of ten. The insult filter is a word list and misses creative abuse. Local DP for the presets (100+ students) and the two-server tie-in were not built.

- **Range checks on encrypted or shared inputs are not solved.** A cheating phone can encrypt or share 1000 instead of 1–5 (or 0/1). Sealed mode discards totals no honest class could produce; two-server mode has no such check yet.
- **Semi-honest model throughout:** Server A could hand phones a fake Server B key, and the host's browser is trusted to forget the class rep's share. Both are part of "a malicious server that changes the code it serves" (out of scope, §4).
- **Live ε 0.1 makes small classes noisy:** about ±8 people per count in a class of 40 (see `eval/results/dp-error.md`). The yes/no alert inherits the same noise.
- **The authorship result in `eval/results/authorship.md` uses synthetic writers** until real, consented samples are put in `eval/data/authorship.jsonl` (git-ignored).

### Phase 1 and 2

- **Approved comments stay on the phone until "I'm done".** Every device then sends exactly one fixed-size message (1536 bytes, base64url), real or dummy. The server only accepts text it signed during the privacy check.
- **Pool items are `{ bullets, tag }` only** (plus the tapped context answer when a context question is on; it feeds the group summary and is removed before anything is shown). No token, no timestamp. They're stored under random keys and shuffled with a cryptographic Fisher–Yates when the whole batch is released.
- **k-threshold uses the true count** (k-anonymity needs a real anonymity set of at least k). **Displayed numbers are suppressed on their noisy value** (F8).
- **Noise is discrete Laplace** (two-sided geometric): exact integer output, so no floating-point leaks.
- **"~N joined" is released over geometrically growing windows** (20 s, 40 s, 80 s, …). Each device joins once, so by parallel composition the whole series costs a single ε (1.0). The raw per-window count is deleted once it has been released.
- **The weather is post-processed from the noisy tag histogram**, so it costs no extra ε.
- **Classes under 15 see the summary only** (Class Voice statements, no individual comments) unless the host chooses otherwise.
- **l-diversity and t-closeness are checked on the true group data** (they are guarantees about the real group, like k-anonymity); group sizes and shares shown are noisy. With two groups, if one fails both are hidden, so the hidden one cannot be found by subtraction.
- **Ratings and comments are pooled separately** in presentation rounds, so a rating cannot be linked to a comment.
- **In local-DP mode every phone reports once per window**, tapped or not, at a random moment, so sending a report reveals nothing.
- **The bot check is a proof-of-work challenge** (no third-party CAPTCHA script).
- **A Content-Security-Policy restricts every request to our own origin.**
- **Two Day tag colours are darker than in the plan** (`--tag-mixed` #8A5F00, `--tag-question` #086E9C). The plan's values pass on white but not on the Day background (#F7F8FC).
