# HushRound

**Say it straight. Stay unseen.** Anonymous, account-free classroom feedback, where every privacy promise is backed by a technique from the course.

This repository contains **Phase 1 (MVP, SP0–SP4)** and **Phase 2 (Classroom-ready, SP5–SP8)** of the plan.

## Planning documents

- [`docs/hushround-plan.md`](docs/hushround-plan.md): the master plan (v3), exactly as written.
- [`docs/features/class-gate.md`](docs/features/class-gate.md): proposed F21 *Class Gate*, peer-approved anonymous questions for live mode (not built yet).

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
npm run build && npm run e2e   # Playwright: full flows against the production build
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
| **Cap** | **5.0** |

High privacy halves every value, including the cap.

What this means in practice:
- **Timed rounds:** two full rounds per session get fresh numbers; after that numbers show "—" (comments and Class Voice statements still appear).
- **Presentation rounds:** two presenters per session get rating averages; later presenters still get their comments, but no averages. Start a new session for the next presenters. Because every report spends from one shared budget, students stay protected even if presenters compare reports.

## Design decisions worth knowing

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
