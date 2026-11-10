# F21 — Class Gate: peer-approved anonymous questions (Live mode)

**Status:** proposed, not built. To be implemented as a new sub-plan (**SP15**) after the master plan's Phase 3.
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
3. **In the pool**: "Your question is waiting to be mixed with others." It is not shown to anyone yet.
4. **Vote** (new screen S11): when a batch is released, every student, **the author included**, sees the same list. Each question has three buttons: **Agree / Disagree / Skip**. One vote per device per question; the vote can be changed until the question's voting window ends.
5. The phone never shows live vote counts, which would allow differencing.

### Professor (laptop / projector, Day theme)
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
| Rewrite into 1–3 neutral bullets, flag personal details | Text anonymization, standard format | 08 | Reuse `rewrite()` and its format checks unchanged. Add a rule that rejects insults and personal attacks. |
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
- **Lifetime:** non-approved questions and all vote counts are deleted when the voting window ends. Approved items keep only the text and the released "~N%". Everything is deleted with the session (24 h, or Close & delete).

---

## 4. The approval test (Sparse Vector Technique)

The question asked every release window, for each open question *i*, is whether at least τ of the voters agree:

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
| Abuse | Insults posted to the class | Rewrite rules neutralise tone; a "reject insults" rule; non-approved items never reach the professor |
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
- No third-party requests (existing Playwright check).

---

## 8. Open decisions

1. **What the percentage counts.** Students who voted (recommended: skipping costs nothing and the threshold can't be blocked by absent devices), or everyone who joined?
2. **Where approved questions appear.** On the projector for the whole class, or only on the professor's own device (host menu)? The projector is more transparent; the host device is more discreet.
3. **Thresholds.** 50% for free questions and 30% for presets, or other values?
4. **Approvals per session.** 5 by default (2.5 of the 5.0 budget with the ~% release), or fewer to leave budget for other modes?
5. **Moderation.** Should the AI reject a question outright (for example insults), or only rewrite it?
