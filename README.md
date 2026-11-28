# HushRound

**Ask it straight. Stay unseen.** Anonymous, account-free questions during a lecture. Students scan a code and ask; the class votes; only the questions most voters agree with reach the professor's screen. Nobody can tell who asked what, not even the professor.

## Planning documents

- [`docs/hushround-plan.md`](docs/hushround-plan.md): the original master plan (v3), exactly as written. It describes the earlier feedback product; see "Removed" below for what changed.
- [`docs/features/class-gate.md`](docs/features/class-gate.md): *Class Gate*, the live-questions design this project is now built around (see its "As built" section).

## How a question reaches the professor

| Step | What happens | Privacy technique (course topic) |
|---|---|---|
| **Ask** | A student scans the rotating QR code and types a question. No account; the phone gets a random per-session token. | Unlinkability: no identity, only a token hash is stored (02) |
| **Reworded** | The privacy check rewrites the question in neutral standard English, removes names and IDs, and flags personal details with a "Use generic version" option. Insults are rejected before any AI call. | Text anonymization against writing style, quasi-identifier flags (08) |
| **Mixed** | Approved questions wait in a pool and reach the class in batches of at least 3, at most once a minute, with a random part kept back. If fewer than 3 are waiting, they still go out once the pool has waited 2 minutes, so a lone question in a quiet class is never stuck (the phone says so before sending). | Threshold-or-timeout pool mix (13) |
| **Voted** | Every phone sees the same list and votes Agree / Disagree / Skip for 90 seconds, one vote per device. Votes are stored apart from the questions. | Unobservability, unlinkability (02, 13) |
| **Approved** | When a question's window ends, one noisy test decides whether enough of its voters agree (about half by default, or about a third if the professor chose that) and at least k voted. Only approved questions reach the professor's screen (and an "On the big screen" list on every phone), with "~N% agree". The rest are deleted unseen. | k-threshold (08), Sparse Vector Technique and Laplace noise through one release pipeline (10, 11) |

## Run it

```bash
npm install
cp .env.example .env.local   # optional: REDIS_URL, AI provider settings, HUSHROUND_SECRET
npm run dev                  # http://localhost:3000
```

- Without `REDIS_URL`, an in-memory store is used (fine for one dev server; on Vercel use Redis, e.g. Upstash).
- The AI provider (for rewording questions) is chosen by environment variables (see `.env.example`):
  - `local`: rule-based rewriter, no network call. The default when no key is set.
  - `anthropic`: Claude, `claude-haiku-5-5` by default.
  - `openai-compatible`: any OpenAI-style `/chat/completions` API (e.g. DeepSeek: base URL `https://api.deepseek.com`, model `deepseek-chat`). Set `HUSHROUND_AI_BASE_URL`, `HUSHROUND_AI_API_KEY`, `HUSHROUND_AI_MODEL`.
- In production, `HUSHROUND_SECRET` is required.

## Tests

```bash
npm test                       # Vitest: logic, API route handlers, contrast, Redis store (if redis-server is installed)
npm run build && npm run e2e   # Playwright: full flows against the production build
npm run eval                   # §13 evaluation → eval/results/ (approval accuracy, mixing incl. quiet classes, authorship)
```

## Where things are

| Part | Where |
|---|---|
| Design tokens, fonts, components, `/styleguide` | `src/design/tokens.ts`, `src/app/globals.css`, `src/components/` |
| Sessions, host key, rotating join code + QR (logo in the centre), device tokens, bot check, expiry, End session, Close & delete, host menu | `src/lib/session/service.ts`, `src/lib/qr.ts`, `src/app/api/`, `src/app/p/[id]`, `src/app/host/[id]` |
| Privacy check: rewrite, standard format, flags, "Use generic version", insult filter | `src/lib/rewrite/`, `src/app/api/sessions/[id]/gate`, `src/app/api/sessions/[id]/generalize` |
| Question pool, voting, approval (Class Gate) | `src/lib/session/gate.ts`, `src/lib/privacy/svt.ts`, `src/components/gate.tsx`, `src/app/r/[id]` |
| Release pipeline, discrete Laplace noise, ε budget | `src/lib/privacy/` |
| Evaluation (§13) | `eval/`, results in `eval/results/` |

## Removed

Built earlier and removed:

| Removed | Why |
|---|---|
| After class (timed comment rounds: mixing with "I'm done" for everyone, k-threshold, Class Voice, co-sign, safe breakdowns with l-diversity / t-closeness, classroom weather, PDF export) | The project now focuses on questions; another team's project covers student feedback |
| Presentations (1–5 rating per presenter with DP averages, one-time presenter report QR) | Same: feedback, not questions |
| "I'm lost" / "Too fast" tap buttons (with local DP for 100+ students) | Too general for a professor to act on; Live questions replaces them |
| Two-server tally and the garbled-circuit yes/no alert (Server B) | One server was chosen; a second service only helps if someone independent runs it |
| Compare two sections (private set intersection) | Rare use case with hand-typed input |
| Speed-test page (Paillier vs two servers) | A report tool, not a feature |
| End of term (course feedback locked until grades are out: Shamir 2-of-3 key sharing and Paillier encrypted ratings) | Universities already run their own course evaluations, and a QR code scanned in class doesn't suit feedback collected across a term |

They are in the git history if they are ever needed again: After class and Presentations before commit "Focus on live questions", the others before commit "Remove features that existed only for topic coverage".

## Cost limits for the AI

- A device needs a valid join code and a solved proof of work before it can call the AI at all.
- Each device gets at most 12 privacy checks per session, and each session at most 600 AI calls in total.
- Input is capped at 1000 characters and output at 1000 tokens per privacy check.

## Privacy budget (ε) per session, Standard level

| Release | ε |
|---|---|
| "~N joined" (once) | 1.0 |
| One decision per approved question (failures cost nothing more) | 0.5 (1.0 under 60 students) |
| "~N% agree" per approved question | 0.3 |
| **Cap** | **5.0** |

High privacy halves every value, including the cap. In practice up to 5 questions (about 3 in classes under 60) reach the screen per session. After that the session stops taking questions (votes could no longer change anything), and the professor can start a new session.

## Design decisions worth knowing

### Everyday words on screen

- **No technical privacy words on screen** (ε, noise, budget, k, shares, encryption). The screens say what happens: "If about half the voters agree, it goes on the big screen", "Your words are reworded so your writing style stays private". The technical detail lives here and in the plan.
- **One typeface, Atkinson Hyperlegible Next** (made by the Braille Institute for low-vision readers), so the projector stays readable from the back row. Its slashed zero keeps 0 and O apart in join codes.
- **No generic template look:** no drop shadows, no pill-shaped buttons, no ALL-CAPS labels, no emoji. The home page shows the four steps a question takes; the logo's wave moves on the home and join screens (and stops for reduced motion).
- **The QR screen always fits one screen** (projector, laptop, tablet in either orientation): the QR, the approved questions and the host buttons scale with the screen, and a tablet held upright puts the QR below the questions.
- **Visible host controls** on the projector: End session, Host menu, Close, Home. "Back to home" on every end screen.
- **Join codes** change every 30 s but keep working for 2 minutes after leaving the screen, and a phone that already joined returns to the same session even from an older code.

### Questions

- **The professor's screen only ever receives approved questions.** Its API response has no field for open questions, only a yes/no "the class is voting now" (every phone already shows that list).
- **Questions reach the class in batches of at least 3**, at most once a minute, with a random part kept back; **or alone after a 2-minute wait** if the class is quiet. Only one time is kept for this (when the pool started waiting), never a time per question.
- **The threshold is the professor's choice at setup:** about half the voters (default), or about a third so a confused minority is heard.
- **When the screen is full** (5 approvals, or the budget is used up) the session stops taking questions and deletes what was waiting, instead of letting students vote on questions that can no longer be approved.
- **The host menu can download the approved questions** as a text file, built in the browser; Close & delete warns that it removes them.
- **The percentage counts only students who voted**; Skip doesn't count.
- **One decision per question**, at the end of its 3-minute window, with a Sparse Vector test that is paid when it starts, so repeated checking can't wear the protection down.
- **Insults are rejected before any AI call** and again after the rewrite; only the author's phone is told, nothing is stored.

### Everywhere

- **The bot check is a proof-of-work challenge** (no third-party CAPTCHA).
- **A Content-Security-Policy restricts every request to our own origin**; fonts, icons and the QR code are all self-hosted or drawn in the browser.

## Limits (stated honestly)

- **Small classes are noisy.** With about 20 voters, roughly one decision in ten goes the wrong way even for questions far from the threshold, and "~N% agree" is only accurate to about ±25 points (see `eval/results/gate-approval.md`).
- **Quiet classes get less mixing.** When few students ask, a question can go out on its own after the 2-minute wait (about 1 run in 5 in a quiet class of 20, see `eval/results/mix-entropy.md`). The rewording still hides the writing style, but a classmate who saw the student typing could guess.
- **The insult filter is a word list** and misses creative abuse.
- **The AI sees the text** before it is rewritten; the student screen says so.
- **The authorship result in `eval/results/authorship.md` uses synthetic writers** until real, consented samples are put in `eval/data/authorship.jsonl` (git-ignored).
