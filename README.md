# HushRound

**Say it straight. Stay unseen.** Anonymous, account-free classroom feedback, where every privacy promise is backed by a technique from the course.

This repository contains **Phase 1 (MVP)** of the plan: sub-plans SP0–SP4.

## Run it

```bash
npm install
cp .env.example .env.local   # optional: REDIS_URL, ANTHROPIC_API_KEY, HUSHROUND_SECRET
npm run dev                  # http://localhost:3000
```

- Without `REDIS_URL`, an in-memory store is used (fine for one dev server).
- Without `ANTHROPIC_API_KEY`, the privacy check uses the rule-based local rewriter. With a key it uses Claude (`claude-opus-5-5` by default, override with `HUSHROUND_AI_MODEL`).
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

## Design decisions worth knowing

- **Approved comments stay on the phone until "I'm done".** Every device then sends exactly one fixed-size message (1536 bytes, base64url), real or dummy. The server only accepts text it signed during the privacy check.
- **Pool items are `{ bullets, tag }` only.** No token, no timestamp. They're stored under random keys and shuffled with a cryptographic Fisher–Yates when the whole batch is released.
- **k-threshold uses the true count** (k-anonymity needs a real anonymity set of at least k). **Displayed numbers are suppressed on their noisy value** (F8).
- **Noise is discrete Laplace** (two-sided geometric): exact integer output, so no floating-point leaks.
- **"~N joined" is released over geometrically growing windows** (20 s, 40 s, 80 s, …). Each device joins once, so by parallel composition the whole series costs a single ε (1.0). The raw per-window count is deleted once it has been released.
- **The weather is post-processed from the noisy tag histogram**, so it costs no extra ε. Each round costs 0.5. The cap is 5.0; High privacy halves every value, including the cap.
- **The bot check is a proof-of-work challenge** (no third-party CAPTCHA script).
- **A Content-Security-Policy restricts every request to our own origin.**
- **Two Day tag colours are darker than in the plan** (`--tag-mixed` #8A5F00, `--tag-question` #086E9C). The plan's values pass on white but not on the Day background (#F7F8FC).
