# HushRound

**Say it straight. Stay unseen.** Anonymous, account-free classroom feedback. Students scan a code and write; nobody can tell who said what.

## Planning documents

- [`docs/hushround-plan.md`](docs/hushround-plan.md): the original master plan (v3), exactly as written.
- [`docs/features/class-gate.md`](docs/features/class-gate.md): *Class Gate*, the live-questions feature (see its "As built" section).

The plan aimed to use every course topic. The course only requires the project to relate to the course, so features that existed only to cover a topic were removed (see "Removed" below).

## The three modes

| Mode | What happens | Main privacy techniques (course topics) |
|---|---|---|
| **After class** | Students write; comments are rewritten, mixed and all shown together. Class Voice merges similar comments; students can co-sign them. Optional context question with a safe group summary. | Mixing and "I'm done" for everyone (13), text anonymization and the k-threshold (08), l-diversity / t-closeness (09), release pipeline (10), differential privacy (11) |
| **Live questions** | Students ask and vote during class. Only questions the class agrees with reach the screen. | Pool mix (13), text anonymization and an insult filter (08), k voters + Sparse Vector Technique (11) |
| **Presentations** | Students scan during the talk; when it ends the professor presses Start rating. Each student gives one 1–5 score and an optional comment; only the presenter sees the result, through a one-time QR. | Mixing (13), DP averages (11) |

## Run it

```bash
npm install
cp .env.example .env.local   # optional: REDIS_URL, AI provider settings, HUSHROUND_SECRET
npm run dev                  # http://localhost:3000
```

- Without `REDIS_URL`, an in-memory store is used (fine for one dev server; on Vercel use Redis, e.g. Upstash).
- The AI provider is chosen by environment variables (see `.env.example`):
  - `local`: rule-based rewriter, no network call. The default when no key is set.
  - `anthropic`: Claude, `claude-haiku-5-5` by default.
  - `openai-compatible`: any OpenAI-style `/chat/completions` API (e.g. DeepSeek: base URL `https://api.deepseek.com`, model `deepseek-chat`). Set `HUSHROUND_AI_BASE_URL`, `HUSHROUND_AI_API_KEY`, `HUSHROUND_AI_MODEL`.
- In production, `HUSHROUND_SECRET` is required.

## Tests

```bash
npm test                       # Vitest: logic, API route handlers, contrast, Redis store (if redis-server is installed)
npm run build && npm run e2e   # Playwright: full flows against the production build
npm run eval                   # §13 evaluation → eval/results/ (tables, CSV, SVG charts)
```

## Where things are

| Part | Where |
|---|---|
| Design tokens, fonts, components, `/styleguide` | `src/design/tokens.ts`, `src/app/globals.css`, `src/components/` |
| Sessions, host key, rotating join code + QR (logo in the centre), device tokens, bot check, expiry, Close & delete, host menu | `src/lib/session/`, `src/lib/qr.ts`, `src/app/api/`, `src/app/p/[id]`, `src/app/host/[id]` |
| Privacy check: rewrite, standard format, flags, "Use generic version" | `src/lib/rewrite/`, `src/app/r/[id]` |
| After class: timed mix, "I'm done" with same-size dummies, k-threshold, Class Voice, co-sign, safe breakdown | `src/lib/session/service.ts`, `src/lib/mix/`, `src/lib/voice/`, `src/lib/privacy/breakdown.ts` |
| Release pipeline, discrete Laplace noise, ε budget, weather | `src/lib/privacy/` |
| Live questions (Class Gate) | `src/lib/session/gate.ts`, `src/lib/privacy/svt.ts`, `src/lib/rewrite/abuse.ts`, `src/components/gate.tsx` |
| Presentations | `finalizePresentation` / `claimReport` in `src/lib/session/service.ts`, `src/app/report/` |
| Evaluation (§13) | `eval/`, results in `eval/results/` |

Crypto library: `@noble/hashes` (SHA-256, HMAC).

## Removed

Built earlier and removed because they existed mainly to cover course topics, not for students or professors:

| Removed | Why |
|---|---|
| "I'm lost" / "Too fast" tap buttons (with local DP for 100+ students) | Too general for a professor to act on; Live questions replaces them |
| Two-server tally and the garbled-circuit yes/no alert (Server B) | One server was chosen; a second service only helps if someone independent runs it |
| Compare two sections (private set intersection) | Rare use case with hand-typed input |
| Speed-test page (Paillier vs two servers) | A report tool, not a feature |
| End of term (course feedback locked until grades are out: Shamir 2-of-3 key sharing and Paillier encrypted ratings) | Universities already run their own course evaluations, and a QR code scanned in class doesn't suit feedback collected across a term |

They are in the git history (before commit "Remove features that existed only for topic coverage") if they are ever needed again.

## Cost limits for the AI

- A device needs a valid join code and a solved proof of work before it can call the AI at all.
- Each device gets at most 12 privacy checks per round, and each session at most 600 AI calls in total.
- Input is capped at 1000 characters and output at 1000 tokens per privacy check.

## Privacy budget (ε) per session, Standard level

| Release | ε |
|---|---|
| "~N joined" (once) | 1.0 |
| Tag counts + weather, per round | 0.5 |
| Class Voice counts, per round (only if there are statements) | 0.5 |
| Co-sign counts, per round (sensitivity 3) | 0.5 |
| Safe breakdown, per round (only with a context question) | 0.5 |
| Rating average, per presenter (one 1–5 score; only with 10+ raters) | 0.5 |
| Live questions: one decision per approved question (failures cost nothing more) | 0.5 (1.0 under 60 students) |
| Live questions: "~N% agree" per approved question | 0.3 |
| **Cap** | **5.0** |

High privacy halves every value, including the cap. In practice: two full "After class" rounds per session get fresh numbers; eight presenters get rating averages; up to 5 questions (about 3 in classes under 60) reach the screen in Live questions. After that, start a new session.

## Design decisions worth knowing

### Everyday words on screen

- **No technical privacy words on screen** (ε, noise, budget, k, shares, encryption). The screens say what happens: "Numbers are approximate, to protect privacy", "Two keys open it". The technical detail lives here and in the plan.
- **One typeface, Atkinson Hyperlegible Next** (made by the Braille Institute for low-vision readers), so the projector stays readable from the back row. Its slashed zero keeps 0 and O apart in join codes.
- **No generic template look:** no drop shadows, no pill-shaped buttons, no ALL-CAPS labels, no emoji. The home page lists the modes in the order they happen across a course; the logo's wave moves on the home and join screens (and stops for reduced motion).
- **The QR screen always fits one screen** (projector, laptop, tablet in either orientation): QR, prompt, timer and host buttons scale with the screen, and a tablet held upright puts the QR below the prompt.
- **Visible host controls** on the projector: Pause, End round, Host menu, Close, Home. "Back to home" on every end screen.
- **Results say only what the data supports:** no weather headline without enough comments for a class mood, chips only for comment types with a real number, and a clear note when a small class has no shared point.
- **Join codes** change every 30 s but keep working for 2 minutes after leaving the screen, and a phone that already joined returns to the same session even from an older code.

### After class, Presentations

- **Approved comments stay on the phone until "I'm done".** Every device then sends exactly one fixed-size message (1536 bytes), real or dummy. The server only accepts text it signed during the privacy check.
- **Pool items are `{ bullets, tag }` only**: no token, no timestamp, random keys, shuffled with a cryptographic Fisher–Yates when the whole batch is released.
- **k-threshold uses the true count** (k-anonymity needs a real anonymity set); **displayed numbers are suppressed on their noisy value**.
- **Noise is discrete Laplace**: exact integers, so no floating-point leaks.
- **"~N joined" is released over geometrically growing windows**; each device joins once, so the series costs a single ε (parallel composition).
- **Classes under 15 see the summary only** (points made by several students) unless the host ticks "Always show individual comments".
- **Breakdown groups need a true size of at least k**, and pass l-diversity and t-closeness on the true data; with two groups, one failing hides both. (The §13 evaluation showed noisy-only k let ~4% of 2–3-person groups through.)
- **Ratings and comments are pooled separately**, so a rating can't be linked to a comment. **Averages need 10+ raters** (`HUSHROUND_MIN_RATERS`).

### Live questions

- **The professor's screen only ever receives approved questions.** Its API response has no field for open questions.
- **Questions reach the class in batches of at least 3**, at most once a minute, with a random part kept back.
- **The percentage counts only students who voted**; Skip doesn't count.
- **One decision per question**, at the end of its 3-minute window, with a Sparse Vector test that is paid when it starts, so repeated checking can't wear the protection down.
- **Insults are rejected before any AI call** and again after the rewrite; only the author's phone is told, nothing is stored.

### Everywhere

- **The bot check is a proof-of-work challenge** (no third-party CAPTCHA).
- **A Content-Security-Policy restricts every request to our own origin**; fonts, icons and the QR code are all self-hosted or drawn in the browser.

## Limits (stated honestly)

- **Small classes are noisy.** Live questions under ~20 voters can approve a weak question about one time in ten; rating averages need 10+ raters.
- **The insult filter is a word list** and misses creative abuse.
- **The AI sees the text** before it is rewritten; the student screen says so.
- **The authorship result in `eval/results/authorship.md` uses synthetic writers** until real, consented samples are put in `eval/data/authorship.jsonl` (git-ignored).
