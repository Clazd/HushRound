# F21 — Class Gate: peer-approved anonymous questions (Live mode)

**Status:** built as sub-plan **SP15** (after Phase 3). Code: `src/lib/session/gate.ts`, `src/lib/privacy/svt.ts`, `src/lib/rewrite/abuse.ts`, `src/components/gate.tsx`. See "As built" at the end for where the build differs from this spec.
**Master plan:** [`docs/hushround-plan.md`](../hushround-plan.md)

> In live mode, any student can ask a question. The question is rewritten so nobody can tell who wrote it, then shown to the **class** (not the professor). Students agree or disagree. Only questions the class approves reach the professor.

---

## 1. Why

- "I'm lost" and "Too fast" are too specific. Students have other things to say during a lecture.
- Anonymous Q&A with upvotes already exists (Slido, Mentimeter, …), but there the presenter usually sees every question as soon as it is posted.
- Class Gate is different in three ways:
  1. **The professor sees nothing until the class approves it.** Questions that don't reach the threshold are deleted unseen.
  2. **Every question is rewritten** into the standard format (F2/F5), so writing style doesn't give the author away.
  3. **Every step is backed by a course technique** with its limits stated (mixing, k-anonymity, differential privacy, optionally MPC).

---

## 2. How it works (user flow)

### Student (phone, Night theme)
1. **Ask** (new screen S10): an empty box, "Ask the class something…". The draft stays in page memory only.
2. **Privacy check**: the same as S3 (F5). It shows "Your words" next to "What the class will see", with flags for personal details. The student approves, edits, or tries again.
   - If the question is insulting or abusive, it is **rejected here**: the student sees "This can't be posted. Please rephrase it as a question about the lecture." It never enters the pool and no other student ever sees it.
3. **In the pool**: "Your question is waiting to be mixed with others." It is not shown to anyone yet.
4. **Vote** (new screen S11): when a batch is released, every student, **the author included**, sees the same list. Each question has three buttons: **Agree / Disagree / Skip**. One vote per device per question; the vote can be changed until the question's voting window ends.
5. The phone never shows live vote counts, which would allow differencing.

### Professor (laptop connected to the projector / smart screen, Day theme)
- The professor's device **is** the screen the class sees, so approved questions appear on the projector for everyone. There is no separate private view.
- The live board shows only **approved** items, for example: "The class asks: can you go over the proof on slide 12 again? (~62% agree)".
- Questions that were not approved are never shown, never counted on screen, and deleted when their voting window ends.

### Preset questions (replace the fixed buttons)
"I'm lost" and "Too fast" become permanent **preset questions** that everyone can vote on at any time:
- "The pace is too fast."
- "I'm lost on the current part."

They use the same mechanism with a **lower threshold** (see §5), so a confused minority is still heard.

---

## 3. Privacy design

| Step | Technique | Course topic | Notes |
|---|---|---|---|
| Rewrite into 1–3 neutral bullets, flag personal details | Text anonymization, standard format | 08 | Reuse `rewrite()` and its format checks unchanged. |
| Reject insults before anyone sees them | Content filter in the rewrite step | — | The rewriter returns a "rejected" result for insults, personal attacks or harassment. The text is dropped immediately, never pooled, never shown, never stored. Only the author is told, privately, on their own phone. |
| Questions are not shown when written | Threshold pool mix | 13 | Same as F15: release a batch when there are ≥ 3 questions **and** ≥ 60 s have passed; a random part stays in the pool; a single question is never released alone. |
| Same screen for everyone | Unobservability | 02, 13 | The author votes like everyone else. Every phone shows the vote screen for every batch, so having asked a question changes nothing visible. |
| Votes stored apart from questions and devices | Unlinkability | 02 | Votes are counters per question; the "one vote per device" check is a separate set of token hashes, as with co-sign. |
| Minimum voters | k-threshold | 08 | A question can only be approved once at least **k** devices have voted on it (default 5). |
| "Did it pass the threshold?" | **Sparse Vector Technique** (AboveThreshold) | 11 | See §4. Questions that never pass cost almost no privacy budget. |
| "~62% agree" shown to the professor | Laplace noise via the F8 pipeline | 10, 11 | Released once, at approval, as "~N%". |
| *(Optional, Phase 3 tie-in)* Votes split between two servers | Additive secret sharing / two-server MPC | 03, 05 | Neither server sees an individual vote. Builds on F18. |

### Data kept
- **Question pool:** `{bullets}` only (no token, no time, no order), as in F4.
- **Votes:** per question, counts `agree`, `disagree`, plus a hash set of devices that voted. The true counts never leave the server.
- **Lifetime:** non-approved questions and all vote counts are deleted when the voting window ends. Approved items keep only the text. Everything is deleted with the session (24 h, or Close & delete).

---

## 4. The approval test (Sparse Vector Technique)

The question asked every release window, for each open question *i*, is whether at least τ of the **students who voted** agree. Students who skipped or didn't open their phone are not counted: many students are watching the professor, not their phone, and that must not block a question.

```
q_i = agree_i − τ · voters_i  ≥ 0 ?
```

- One device changes `agree_i` and `voters_i` by at most 1, so the sensitivity of `q_i` is `max(τ, 1 − τ) ≤ 1`.
- **AboveThreshold** (Dwork & Roth, Alg. 1):
  - Draw a noisy threshold `ρ = Lap(2/ε₁)` once per run.
  - For each check, test `q_i + Lap(4/ε₁) ≥ ρ`.
  - On the first "yes", approve that question, then start a new run with a fresh `ρ`.
  - "No" answers cost nothing extra: each run (= each approval) costs **ε₁** in total.
- **Approval also requires `voters_i ≥ k`** (true count, the same rule as the comment k-threshold: it only reveals "at least k voted").
- **Budget:**
  - `ε₁ = 0.5` per approved question, plus `ε₂ = 0.3` to release its "~N%".
  - Cap approvals per session (default 5) so the session cap of 5.0 is respected.
  - High privacy halves every value, as everywhere else.

| Item | Threshold τ | Window | Default |
|---|---|---|---|
| Free question | 50% of voters | 3 min after release | k = 5 |
| Preset ("Too fast", "I'm lost") | 30% of voters | rolling, re-checked every release window | k = 5 |

---

## 5. Threats added to §4 of the plan

| Attack | Example | Defence |
|---|---|---|
| Timing correlation (text) | A classmate stops typing and a question appears | Batched release with the pool mix, never one at a time |
| Content seen by classmates | "As the only one who missed the lab…" | Privacy check + flags before the question enters the pool |
| Voting reveals the author | The author never votes on their own question | The author sees and votes like everyone else |
| Ballot stuffing / fake devices | One person with 10 phones pushes a question through | Bot check, one vote per device, τ over voters, the n−1 device-count warning |
| Differencing on votes | Watching a count rise after someone taps | No live counts anywhere; approval is a noisy yes/no |
| Abuse | Insults posted to the class | Rejected at the privacy check: never shown to students or the professor, never stored |
| Host joins as a student | Sees the question pool before approval | Accepted: the pool is meant to be seen by the class; the protection is anonymity, not secrecy from classmates |

---

## 6. Changes needed in the master plan

- **§2 Non-goals:** remove "Live free-text Q&A (live mode is taps only)" and replace it with "Live free-text questions only through Class Gate (F21)".
- **§4 Threat model:** add the rows in §5 above.
- **§6 Feature map:** add `F21 | Class Gate: peer-approved anonymous questions | 02, 08, 10, 11, 13 (03, 05 optional) | 4`.
- **§8.5 Budget table:** add "Class Gate approval (per approved question) 0.5" and "Class Gate ~% (per approved question) 0.3".
- **§10.6 Screens:** add S10 *Ask* and S11 *Vote*, and an "Approved questions" panel on the H3 live board.
- **§17:** add sub-plan SP15 (below).

---

## 7. SP15 — Class Gate (sub-plan for implementation)

**Scope**
- S10 *Ask*: reuse the S2/S3 privacy-check flow with the label "What the class will see".
- Insult filter in the rewrite step: rejected questions are dropped at once and only the author is told.
- Question pool with the threshold pool mix (reuse `splitPool` / F15 logic from `src/lib/session/live.ts`).
- S11 *Vote*: Agree / Disagree / Skip per question, one vote per device, changeable within the window.
- The two preset questions replace the "I'm lost" / "Too fast" buttons (keep local DP for 100+ devices for presets, as F11).
- The Sparse Vector Technique approval test and the k-threshold on voters.
- Professor view: approved items only, with "~N% agree".
- Deletion of non-approved questions and of all vote counts at the end of their window.

**Reuse:** `rewrite()`, `signPreview` / `signItem`, `withLock`, `trySpend`, `releaseCount` / `fromNoisy`, the bot check, `Released` values in every API response.

**Done when**
- A question is never shown to students alone or right after it was written (statistical test on release batches, as in SP6).
- The professor's API response never contains a non-approved question (route-handler test that walks the response).
- An approval needs ≥ k voters and passes the noisy threshold. A simulated class with true agreement of 70% is approved in most runs, and one with 20% is rarely approved.
- Rejected questions cannot be passed by repeated checking: a test drives 1000 checks and the budget spent stays at ε₁ × approvals.
- Writers and non-writers see an identical vote screen and send identical-size vote requests.
- Vote counts and non-approved questions are gone from the store after their window (store dump test).
- An insulting question is rejected at the privacy check and never appears in any student's or the professor's API response, nor in the store.
- No third-party requests (existing Playwright check).

---

## 8. Decisions

### Decided (by the project owner)
1. **The percentage counts only the students who voted.** Students who are watching the professor instead of their phone don't count against a question.
2. **Approved questions appear on the professor's screen, which is the projector / smart screen.** The whole class sees them. (The professor's device is the projected screen, so there is no separate private view.)
3. **Insulting questions are rejected and never shown to students** (or the professor). Only the author is told, privately, and asked to rephrase.

4. **Thresholds: 50% of voters for a free question, 30% for the presets** "Too fast" and "I'm lost".
   - Example: 20 students vote on "Can you redo slide 12?". It needs 10 agrees to reach the screen. A preset needs only 6.
   - Presets are lower because if 6 of 20 voters are lost, the professor should know, even if most of the class is fine.

5. **Option A: at most 5 approved questions per session, each shown with "~N% agree".** (Decided after SP14.)
6. **Adapt to class size:** under 60 students joined, each decision spends twice as much (ε 1.0 instead of 0.5) so it is reliable; about 3 questions then fit in a session instead of 5. (Decided after SP14.)

### Background for decisions 5 and 6 (kept for the report)

5. **How many approved questions can reach the screen per session, and what is shown with them.**

   *Why there is a limit at all.* Asking, rewriting and voting are unlimited, and questions that fail the vote cost no privacy (Sparse Vector Technique). But every question that **reaches the screen** reveals a little about how the class voted. Differential privacy protects each single result, and its protection (ε) adds up with every result:

   | Results released | Total ε | How much the results can shift because of one student |
   |---|---|---|
   | 1 | 0.8 | at most about 2× |
   | 5 | 4.0 | at most about 55× |
   | 40 | 32 | effectively no protection |

   *Attack without a limit:* post "Is the pace too fast?" 40 times, reworded. Averaging 40 noisy "~N%" results gives the exact count (say 12 of 22). Repeat after one student leaves (11 of 21), and that student's vote is exposed. The session budget (5.0) prevents this, and the question limit is that budget applied to Class Gate.

   *Options:*

   | Option | Questions that can reach the screen | Shown on screen | Privacy |
   |---|---|---|---|
   | A | 5 | Question + "~62% agree" | Strong |
   | B (recommended) | about 8 | Question + "Approved by the class" (no number; cheaper per question) | Strong |
   | C | about 6 | Question + a rough band ("about half", "most of the class") | Strong |
   | D | unlimited | Question + "~62% agree" | Weak: the attack above works |

   More questions can also fit by spending less per decision, at the cost of noisier decisions: 0.5 each gives about 8, 0.2 each gives about 20, but borderline questions then pass or fail almost at random.

   After the limit, students can still ask and vote, but the screen says "Question limit reached for this session". The professor can start a new session.

6. **Reliability in small classes (known weakness).**
   - With ε = 0.5 per decision, the noise in the approval test is worth about ±8 votes.
   - With 25 voters, a question at 70% agree and one at 30% agree can both pass or both fail, close to a coin flip. Decisions become reliable at roughly 60+ voters.
   - This does not weaken privacy; it hurts usefulness in small classes.
   - Possible fixes, to choose from:
     - Turn Class Gate on only in larger classes (as local DP turns on at 100+), and keep simple taps below that.
     - Spend more per decision in small classes (for example 1.0 each): fewer questions (about 4), but reliable ones.
     - Combine: approval needs at least k voters plus a clear majority, and the screen shows "Approved" without a number.
   - The SP15 "Done when" item "70% approved in most runs, 20% rarely" is tested at 30 voters (ε 1.0) and at 100 voters (ε 0.5).

---

## 9. As built (SP15)

- **One decision per item, at the end of its window** (a question's 3 minutes; the presets every 3 minutes, after which their votes start over). The spec said "re-checked every release window"; the build showed that checking the same item every minute lets a failing preset pass by luck sooner or later (the budget still held, but the screen would show things the class didn't want). One decision per item makes "repeated checking" impossible by construction. Release windows still run every 60 s, for the pool mix.
- **Budget:** each Sparse Vector run is paid when it starts (ε 0.5, or 1.0 under 60 students), and each approval adds ε 0.3 for its "~N% agree". A run is only started if the approval and its percent would still fit. Standard level: 5 × 0.8 = 4.0 on top of "~N joined" (1.0) = the 5.0 cap. Small class: 3 × 1.3 = 3.9.
- **"~N% agree"** is the ratio of a noisy agree count and a noisy voter count (ε 0.15 each), rounded to 5%. With 30 voters it is accurate to roughly ±15 points; if the noisy voter count is below k, or the noisy percent is below the approval bar τ (it would contradict "Approved"), the screen shows "Approved" without a number. Both rules only look at noisy values and the public τ, so they are post-processing (no extra ε).
- **Insult filter:** rule-based, run before any AI call and again on the rewritten text: profanity and slurs always, insult words only when aimed at a person ("you are useless", "stupid prof"), so "is this a stupid question?" passes. A word list misses creative abuse.
- **Not built:** local DP for the presets in classes of 100+ (the presets use the central Sparse Vector test like every other item), and the optional two-server tie-in.
- **Class Gate is a choice inside Live signals** ("What students can do": Tap signals / Class Gate). The tap mode, with all its Phase 2 and 3 options, is unchanged.
- **Later (owner's request): the two preset questions were removed.** "The pace is too fast" and "I'm lost" were too general for a professor to act on. Live questions now has only questions written by students, and the "I'm lost / Too fast" tap mode was removed from the app too.
- **Later (owner's request): Live questions became the whole product.** After class (timed comment rounds) and Presentations (presenter ratings) were removed, because another team's project covers student feedback. Sessions now always start in Live questions, the setup screen only asks for the privacy level, the minimum voters (k) and the expected class size, and the host's only action besides Close & delete is End session. The AI privacy check now rewrites a *question* (it keeps a question a question) instead of a feedback comment. The evaluation that used to measure DP error on comment counts and rating averages now measures how reliably the Sparse Vector test approves questions (`eval/results/gate-approval.md`).
- **Flow review (owner's request):**
  - *Threshold-or-timeout mix.* Fewer than 3 waiting questions still go out once the pool has waited 2 minutes (`CONFIG.gate.maxWaitSec`), so a lone question in a quiet class is no longer stuck forever. Only the time the pool started waiting is stored, never a time per question. Questions kept back by a release start a new wait. The phone tells the student this before they send.
  - *Vote window 90 s* instead of 3 minutes, so a question reaches the screen in about 1½–2½ minutes when the class is active (up to about 4 for a lone question), instead of 3–4.
  - *Threshold chosen by the professor:* about half of the voters (default) or about a third (the old preset threshold, so a confused minority is heard). Sensitivity stays max(τ, 1 − τ) ≤ 1.
  - *Screen full:* once 5 questions are approved (or the budget is used up), no new questions are checked, asked or released, and what was waiting or being voted on is deleted. Before, students were told "you can still vote" on questions that could no longer be approved.
  - *Students see the approved list* ("On the big screen") on their phones, the same for everyone.
  - *The projector says "The class is voting on questions now"* while there is something to vote on (no count; the list is on every phone anyway), so the professor knows it's working.
  - *The host menu can download the approved questions* as a text file, built in the browser. Close & delete warns that it removes them.
- **Course alignment (COE 426 lectures 11–14) and simpler setup:**
  - *DP fix: the minimum-voters rule is inside the noisy test.* The approval query is now q = min(agree − τ·voters, voters − k) ≥ 0, still sensitivity ≤ 1. Before, "at least k voted" was checked on the TRUE count before the noisy test, so a question with k−1 voters had probability 0 of approval and one with k voters had more: an unbounded ratio, which is not ε-DP under the lecture's definition. A side effect: a question with fewer than k voters can now (rarely) be approved, and every question gets its one noisy check (all "no" answers share one Sparse Vector run, as before).
  - *Pool mix in the lecture's terms* (`src/lib/mix/pool.ts`): threshold b = 3, at most one flush per Δ = 60 s, each question kept back with probability p = 0.3 (at least b still go out), timeout L_max = 120 s for fewer than b. Before, a uniformly random number of questions was kept back. The evaluation now uses this exact function.
  - *One ε for every class:* 1.0 per decision (was 0.5, or 1.0 under 60 students), so at most 3 approved questions per session (1.0 + 3 × 1.3 = 4.9 ≤ 5.0).
  - *Setup has one choice:* how many voters must agree. Removed: privacy level (Standard / High), minimum voters (k is fixed at 5), expected class size and its fake-device warning.
  - *Evaluation reports the lecture's metrics:* P_link = 1/b, A = 1 − 1/N, entropy, latency, and the design rule B_min/λ ≤ Δ ≤ L_max (`eval/results/mix-entropy.md`).

### Rounds run by the professor (replaces the timed pool mix)

- *Why:* a timer had to choose between a lone question going out after 2 minutes (in a quiet class) and waiting forever, and a professor had no say over when questions appear. Rounds remove that choice.
- *Flow:* **Collect** (students ask; nothing is shown; the professor can **Close joining**, which removes the QR code and stops making join codes) → **Start vote** (the whole pool, up to 12, goes out as one shuffled batch, only if at least b = 3 are waiting; refused otherwise with "Not enough questions yet", never the count) → **Vote** (90 s, or **End vote**) → **Results** (one SVT decision per question, the rest deleted) → next round.
- *Removed:* Δ = 60 s release windows, the keep-back probability p, the 2-minute timeout (`HUSHROUND_LIVE_INTERVAL_SEC`, `HUSHROUND_GATE_MAX_WAIT_SEC`). No time is stored with a question or with the pool.
- *Asking limit:* 2 questions per device per round (was per window).
- *Known leak:* the refusal tells the professor "fewer than 3 are waiting". The professor's API still has no count field (only round, phase and when the vote ends, which every phone shows anyway).
- *Evaluation:* `eval/results/mix-entropy.md` now simulates rounds (a vote every 3, 5 or 10 minutes): no question ever goes out alone; the costs are waiting time and refused taps in quiet classes, and waiting several rounds in very busy ones (12 per vote).
- *Stop questions* (added after rounds): the professor can refuse new questions (`close-ask` / `open-ask`). The privacy check is refused too, so no AI call is spent on a question that can't be sent. Start vote keeps sending the ones already waiting, at most 12 per vote and never fewer than 3; a remainder of 1 or 2 is deleted unseen when the session ends. Rejected questions are never shown: they are deleted when their vote ends.
- *No "~N% agree"* (removed after the projector redesign): approved questions are shown as text only (the approval time was later removed from the screens too: it adds nothing and is one more piece of timing metadata). The percentage cost ε 0.3 per approval, was about ±20 points in a class of 30 (an approved question could show "~0% agree"), and added nothing the approval doesn't already say. Budget now: 1.0 ("~N joined") + 3 × 1.0 = 4.0 ≤ 5.0. The approved record keeps only `{id, bullets, at}`.
- *Pool keep-back is back, inside rounds* (owner's request): at Start vote each waiting question is kept for the next vote with probability p = 0.25 (`CONFIG.mix.keep`, `selectBatch` in `src/lib/mix/pool.ts`); at least b = 3 still go out, and nothing is kept once Stop questions is on, so the last questions still get their vote. A vote can therefore hold questions from earlier rounds, so who typed during a round no longer points into that round's vote. p was chosen from this project's simulation, not the lecture's example (`eval/results/mix-entropy.md`, "Choosing the keep-back p"): about 97% of votes mix rounds in a normal class of 40 (about 60% without), for 1–2 minutes more waiting; larger p adds little mixing and more waiting.
- *One round on the screen at a time* (owner's request): the projector and the phones show only the last vote's approved questions. They stay up while students ask again (so the professor can answer them), and leave the screen and the server when the next vote starts (data minimization). The fixed "3 places" with empty slots are gone. The limit is still 3 approvals per session (`GateState.approvals`), because every approval spends ε whatever the screen shows; when it is reached the screen says "Session limit reached". The host menu shows "N of 3 approved this session" and downloads what is on the screen now.
- *No session limit, questions per round, and combining similar questions* (owner's request): the 3-approval limit is gone. It hurt utility (a professor who wants more questions starts a new session and the limit resets, so it protected nobody), and a limit across sessions would need linking students. Every decision still costs ε = 1; the host menu shows the session's total in a collapsed "Privacy details" section (`Budget` is now just `{ spent }`). The professor picks **questions on the screen per round** at setup (3, 5 or 8; 5 by default, `CONFIG.gate.perRound`): extra approved questions wait in `GateState.queue`, come first next round without a new vote, and are deleted when the session ends; the host only sees `more: true`. At **Start vote** similar questions are combined (`src/lib/rewrite/merge.ts`): with an AI provider the AI groups the reworded texts (outside the session lock, counted against `aiCallsPerSession`), without one only exact repeats (ignoring case, punctuation, spacing). Repeats of a question on the screen or waiting are dropped. A combined card keeps the clearest wording and an `askers` count (server only, never in a view), and the threshold b counts askers, not cards. Setup now uses plain words with the recommended choices already picked.
