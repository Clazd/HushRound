# HamsRound

**Ask it straight. Stay unseen.** Anonymous, account-free questions during a lecture. Students scan a code and ask; the class votes; only the questions most voters agree with reach the professor's screen. Nobody can tell who asked what, not even the professor.

## Planning documents

- [`docs/hushround-plan.md`](docs/hushround-plan.md): the original master plan (v3), exactly as written. It describes the earlier feedback product; see "Removed" below for what changed.
- [`docs/features/class-gate.md`](docs/features/class-gate.md): *Class Gate*, the live-questions design this project is now built around (see its "As built" section).
- [`docs/presentation-notes.md`](docs/presentation-notes.md): how the project maps to the COE 426 lectures, and what to put on each slide of the term-project presentation.

## How a question reaches the professor

| Step | What happens | Privacy technique (course topic) |
|---|---|---|
| **Ask** | A student scans the rotating QR code and types a question. No account; the phone gets a random per-session token. | Unlinkability: no identity, only a token hash is stored (02) |
| **Reworded** | The privacy check rewrites the question in neutral standard English, removes names and IDs, and flags personal details with a "Use generic version" option. Insults are rejected before any AI call. | Text anonymization against writing style, quasi-identifier flags (08) |
| **Mixed** | Approved questions wait in a pool, unseen. When the professor taps **Start vote**, all of them reach the class as one batch, only if at least b = 3 are waiting (otherwise the tap is refused without saying how many). Questions asked during a vote wait for the next round. | Threshold batch mix, one per round, secret random order (13) |
| **Voted** | Every phone sees the same list and votes Agree / Disagree / Skip for 90 seconds, one vote per device. Votes are stored apart from the questions. | Unobservability, unlinkability (02, 13) |
| **Approved** | When a question's window ends, one noisy test decides whether enough of its voters agree (about half by default, or about a third if the professor chose that) and at least k = 5 voted: q = min(agree − τ·voters, voters − k) ≥ 0. Both rules are inside the noisy test, so the decision is ε-DP. Only approved questions reach the professor's screen (and an "On the big screen" list on every phone), as text only: no count or percentage. The rest are deleted unseen. | Sparse Vector Technique built on Laplace noise, release pipeline (10, 11) |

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
| Threshold batch mix (b) | `src/lib/mix/pool.ts`, rounds in `src/lib/session/gate.ts` |
| Release pipeline, discrete Laplace noise, ε budget | `src/lib/privacy/` |
| Evaluation (§13) | `eval/`, results in `eval/results/` |
| How-it-works demo (`/how`) and the long team walkthrough with voice-over (`/how/team`, `npm run narrate`) | `src/demo/`, `src/demo/team/`, `scripts/narrate.mjs` |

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
| Setup options: privacy level (Standard / High), minimum voters, expected class size, and a larger ε budget for classes under 60 | Fewer settings to explain: one ε per decision for every class, k fixed at 5. The only choice left is how many voters must agree |

They are in the git history if they are ever needed again: After class and Presentations before commit "Focus on live questions", the others before commit "Remove features that existed only for topic coverage".

## Cost limits for the AI

- A device needs a valid join code and a solved proof of work before it can call the AI at all.
- Each device gets at most 12 privacy checks per session, and each session at most 600 AI calls in total.
- Input is capped at 1000 characters and output at 1000 tokens per privacy check.

## Privacy budget (ε) per session

The ε values add up (sequential composition, lecture 12):

| Release | ε |
|---|---|
| "~N joined" (once for the whole series: each phone joins in exactly one time window, so parallel composition applies) | 1.0 |
| One decision per approved question (questions that fail cost nothing more) | 1.0 |
| **Total for n approved questions: 1.0 + n × 1.0** | **shown to the host, no cap** |

Approved questions are shown without "~N% agree": every question on the screen was approved anyway, and a number would cost ε 0.3 more each while saying little (it was ±20 points in a class of 30).

There is no cap per session: a cap only pushed professors to start a new session (which resets it), and a cap across sessions would mean linking students between sessions. The host menu shows the session's total under "Privacy details".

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
- **The professor runs rounds:** students ask (nothing is shown), the professor taps **Start vote** and every waiting question reaches the class together (at least 3), the class votes for 90 s (or until **End vote**), then the results. **Close joining** removes the QR code; no join code exists until it is opened again. **Stop questions** refuses new questions, so the next votes only finish the ones already waiting (still at least 3 per vote). No time is kept with a question.
- **The threshold is the professor's only setting:** about half the voters (default), or about a third so a confused minority is heard.
- **Questions per round on the screen:** the professor picks 3, 5 (default) or 8 at setup. Extra approved questions wait and come first next round, without a new vote; they are deleted if the session ends first.
- **Similar questions are combined** at Start vote (AI grouping on the reworded text; exact repeats only without an AI provider). Repeats of a question already on the screen are dropped. The "at least 3" rule counts askers, not cards.
- **The host menu can download the approved questions** as a text file, built in the browser; Close & delete warns that it removes them.
- **The percentage counts only students who voted**; Skip doesn't count.
- **One decision per question**, at the end of its 90-second window, with a Sparse Vector test that is paid when it starts, so repeated checking can't wear the protection down. The "at least k voted" rule is part of that noisy test, never a check on the true count (a true-count check would make "approved" impossible with k−1 voters and possible with k, which is not ε-DP).
- **Insults are rejected before any AI call** and again after the rewrite; only the author's phone is told, nothing is stored.

### Everywhere

- **The bot check is a proof-of-work challenge** (no third-party CAPTCHA).
- **A Content-Security-Policy restricts every request to our own origin**; fonts, icons and the QR code are all self-hosted or drawn in the browser.

## Limits (stated honestly)

- **Small classes are noisy.** With about 20 voters, roughly one decision in ten goes the wrong way even for questions far from the threshold (see `eval/results/gate-approval.md`). Because the minimum-voters rule is noisy too, a question with fewer than 5 voters can (rarely) be approved.
- **Fake devices.** One person with several phones can vote several times and shrink the anonymity set. The proof-of-work bot check and one join per device only partly help; for a group of g devices the DP guarantee weakens to g·ε (group privacy).
- **Classes under 5 students** can't be anonymous whatever the technique.
- **Quiet classes wait longer.** A question never goes out alone, so with few students asking, Start vote is refused until 3 are waiting (see `eval/results/mix-entropy.md`). A question still waiting when the session ends is deleted unseen.
- **The refusal says a little.** "Not enough questions yet" tells the professor that fewer than 3 are waiting (never how many, never who).
- **The insult filter is a word list** and misses creative abuse.
- **The AI sees the text** before it is rewritten; the student screen says so.
- **The authorship result in `eval/results/authorship.md` uses synthetic writers** until real, consented samples are put in `eval/data/authorship.jsonl` (git-ignored).
