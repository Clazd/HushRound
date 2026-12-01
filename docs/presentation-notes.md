# Presentation notes (COE 426 term project)

Notes for building the slides later. Everything here matches the code as it is now.

## What the doctor asks for

From `term-project-guidelines.pdf` and the slide template:

- **10 minutes per team:** 7 minutes of presentation and demo, then 3 minutes of questions. **Every team member must talk** and be ready for questions.
- **4 slides** in the template:

  | Slide | Content | Time |
  |---|---|---|
  | 1 | Title | ~30 s |
  | 2 | Privacy problem and adversary model | ~1.5 min |
  | 3 | Solution and design | ~2 min |
  | 4 | PoC demo, evaluation and limitations | ~3 min |

- **Submission:** one PDF on Gradescope: the slides first, then supporting material (screenshots, code snippets, **relevant links**).
- **Grade:** Technical quality 70%, Communication 30%.
  - Technical quality covers the problem, the adversary model, the solution, a working PoC, evaluation and limitations, and innovation ("beyond basic course examples").
  - Communication covers clarity, organization, timing, the demo and answers to questions.
- One technique is enough ("one or more techniques covered in the course"). We use two in depth:
  - **anonymous communication** (a mix)
  - **differential privacy** (noisy approval)

  Text anonymization (the AI rewording) can get one line.

## Link and QR code

- **Slide 4:** put a QR code that opens the app (`hamsround.vercel.app` once the project is renamed) and the link under it. Classmates can scan it and take part in the live demo, which is the most convincing demo we can give.
- **Supporting material in the PDF:** the link again, plus the GitHub link if we share the code.
- The app's own QR code, on the projector, is the join code for one session. It is not the same as the slide QR, which only opens the website.

## Slide 1: Title (~30 s)

- Name: HamsRound (after the rename). *Hams* (همس) means "whisper".
- One line: *Students ask questions in class anonymously; only questions the class agrees with reach the professor, and nobody can tell who asked.*

## Slide 2: Problem and adversary (~1.5 min)

**Privacy problem.** Students don't ask questions in class because they fear looking slow or being judged by the person who grades them. "Anonymous" tools still leak **metadata** (lecture 13: "who is communicating with whom, when, and how often"):

- The professor sees who stopped typing just before a question appeared (timing).
- The writing style gives the student away.
- A live counter jumps when one student votes.

**Privacy goal.**
- **Sender anonymity:** nobody can link a question to its author.
- No single vote can be learned from what is shown on the screen.

**Adversary model** (lecture 13 vocabulary):

| Adversary | What it can do | What it wants |
|---|---|---|
| Professor (host) | Watches the room and the projector; can join as a student (a **local, passive observer**) | Who asked, how someone voted |
| Classmates | See the phones around them and the class list | Same |
| Server operator | Runs the mix; assumed **honest-but-curious** ("assuming honest mix", lecture 13) | — |

Out of scope: a malicious server, a professor who forces a student to show their phone, and classes under 5 students.

## Slide 3: Solution and design (~2 min)

A diagram of the path of one question:

```
Ask → Reword (anonymization) → Pool mix, one batch per round (anonymous communication) → Class votes → Noisy approval (DP) → Projector
```

**1. Threshold pool mix in rounds (lecture 13, slides 26–35).** The professor runs the session in rounds:

1. **Collect:** the QR code is on the projector, students ask, nothing is shown anywhere. The professor can tap **Close joining** to remove the QR code.
2. **Start vote:** the professor taps it. The waiting questions go to the class as **one batch** in a secret random order, but only if at least **b = 3** are waiting. Otherwise the tap is refused ("Not enough questions yet") without saying how many wait. **Pool:** each waiting question is kept back at random for the next vote (p = 0.25), but at least 3 always go out. So a question in a vote may have been written in an earlier round, and seeing who typed during this round doesn't point into this vote. **Similar questions are combined** first: if three students ask "can you explain slide 23?" in different words, the class votes on one card (the AI groups them; without an AI provider only exact repeats are combined). Only the already-reworded text is used, and a question that repeats one already on the screen is dropped. The threshold counts askers, not cards, so that one card from three students can go out on its own: any of the three could have asked it.
3. **Vote:** 90 seconds (or until the professor taps **End vote**). No live counts.
4. **Results:** one noisy decision per question; approved ones go on the projector, the rest are deleted. The professor chose at setup how many go on the screen per round (3, 5 or 8; 5 by default). If more are approved, a random few are shown and the rest wait and come first next round, without a new vote (choosing among approved questions at random uses no votes, so it costs no ε). Then the next round. The approved questions stay up while students ask again, so the professor can answer them; when the next vote starts they leave the screen and are deleted from the server. The screen only ever shows the last vote's results.
5. **Finishing up:** the professor can tap **Stop questions**. Phones lose the question box, and the next votes only go through the questions already waiting. Nothing is kept back any more, so they all get a vote (still at least 3 per vote, so the last one or two can't go out alone; they are deleted when the session ends).

| Lecture idea | In HamsRound |
|---|---|
| Threshold mix: flush at **b** messages | A vote needs at least **b = 3** questions, so a question never goes out alone |
| When to flush (timed mix: every Δ) | The professor decides by tapping Start vote; one flush per round |
| Pool mix: keep some messages back at each flush | Each waiting question is kept for the next vote with p = 0.25 (at least b still go out), so votes mix questions from different rounds |
| Secret permutation π | Questions appear in a cryptographically random order |
| Equalize message sizes (slide 25) | Every question is reworded into the same short format |
| Design rule: anonymity vs latency (slides 31–32) | We always choose anonymity: in a quiet class a question waits longer, but never goes out alone. Expected batch E[B] = λ·R for a round of R minutes. |

**Why p = 0.25 (our value, not the lecture's).** We chose it with our own simulation (`eval/results/mix-entropy.md`, "Choosing the keep-back p"). In a normal class of 40, a vote mixes rounds about 97% of the time with p = 0.25, against about 60% with no keep-back, for 1–2 minutes more waiting on average. Higher values barely add mixing but make questions wait longer, and more are still waiting when the lecture ends. Every parameter in HamsRound is chosen like this, for this app and its class sizes, not copied from a slide.

**2. Differential privacy (lectures 11–12).**

| Lecture idea | In HamsRound |
|---|---|
| Neighbouring databases: add or remove one record (I-11) | One student's phone votes or doesn't |
| Laplace mechanism, scale Δf/ε (II-6) | Noise on "~N joined" (an integer version of Laplace), and inside the Sparse Vector test |
| Global sensitivity (II-7) | One phone changes each count by at most 1 |
| Sequential composition (II-17) | ε adds up per session: 1.0 + n × 1.0 for n approvals. The host menu shows the total under "Privacy details"; there is no cap (see the questions below) |
| Parallel composition (II-18) | "~N joined" is counted over separate time windows; each phone is in exactly one, so the whole series costs ε once (the slide's "disjoint subsets" case) |
| Post-processing (II-15) | Rounding, and "few" for small noisy counts |
| Post-processing (II-16) | Which approved questions go on the screen this round, and which wait, is chosen at random among already-approved ones: no extra ε |
| Data minimization | Approved questions are shown as text only: no count and no "~N% agree" (it would cost ε 0.3 each and every question shown was approved anyway). They are also deleted when the next vote starts, so the server never keeps more than one round's questions. |

**Added value (what goes beyond the course examples):** the **Sparse Vector Technique**, which isn't in the slides. Explain it like this:

- We must decide "does this question have enough agreement?" for many questions.
- With the plain Laplace mechanism, every check costs ε, so the session's total would grow with every question checked, approved or not.
- SVT adds Laplace noise to the threshold once and to each check, and stops at the first "yes". So **all the "no" answers together cost ε only once**. Questions the class rejects are almost free.
- The test is q = min(agree − τ·voters, voters − k) ≥ 0. It means "about half of the voters agree, **and** at least k = 5 voted", with sensitivity 1.
- Each question is decided **once**, at the end of its 90-second vote. Checking again can't push a rejected question through.

Other added value: the AI rewording that hides writing style, the AI combining similar questions before a vote (fewer repeats on the screen, and each card stands for more askers, so a bigger anonymity set), and integrating the mix with DP in one working app.

## Slide 4: Demo, evidence and limitations (~3 min)

**Demo (about 2 minutes):**
1. Open the app (QR on the slide) and press Start. Show that the setup has only one choice.
2. Students scan the code on the projector and ask a question. Show the privacy check: "What the class will see" next to the original.
3. Tap **Close joining**: the QR code disappears. Show that nothing appears on the projector or the phones yet.
4. Tap **Start vote**: the questions reach every phone together, in random order. (With fewer than 3 waiting, the tap is refused: show that too if it happens. With more than 3, one or two may be kept back for the next vote: that is the pool.)
5. The class votes; tap **End vote** when everyone has voted. Only approved questions reach the projector, as text only.
6. To finish: tap **Stop questions**, then **Start vote** again for the questions that were asked during the vote.

The vote lasts 90 s unless you tap End vote, so a live round takes about 2 minutes. Keep `docs/HushRound-demo.mp4` ready as a backup in case the network fails.

**In-site walkthrough (about 1 minute 35 seconds; it has a short voice-over but starts muted, so tap the speaker icon only if you want the voice instead of talking over it):** open `/how` on the projector. It plays Ali's question from both sides, the student's phone and the professor's projector, in 8 chapters. Chapter 4 (Mixed) shows the pool: four questions wait, the professor taps Start vote, three go to the vote and one, picked at random, stays on the server for round 2. Chapter 6 (Decision) zooms into the server's bar for one question: the true share, the noise added to it, the noise added to the "half agree" line, then approved or deleted. Pause there to explain SVT. Chapter 7 ends with the professor tapping Next round. Chapter 8 (Round 2) runs the same steps again on both sides: the question kept in round 1 is still waiting on the server and new ones join it, the professor taps Start vote, the vote clears round 1's questions from the screen, the phones vote on only the new questions, one more is approved, and the professor taps Next round: there is no limit on rounds or on approvals per session. One vote can still hold up to 12 questions. `/how?course=1` adds the technique and parameters under each caption; keep that view out of the class presentation. Click a chapter button to jump while you explain it. It needs no live students, so it is also the safe fallback when the live round can't run.

**Team walkthrough (about 12 minutes, with a voice-over):** `/how/team` is the long version for the three of us, not for the class. It plays the same 8 chapters with the technique labels, then five deep dives the short demo leaves out (every number and what it means, starting with ε = 1; combining similar questions; questions per round; the privacy budget; the limits and how to present them) and a last chapter with the six questions the doctor is most likely to ask. It explains the final design only, not how it changed. Every chapter has an English voice-over (ElevenLabs, voice Brian) and subtitles; a scene shorter than its voice plays in slow motion to fill it, so nothing freezes. Send the team the video file `docs/HamsRound-team-walkthrough.mp4` (about 55 MB, 1600 × 1010), or the link to `/how/team` once the site is deployed. `npm run video:team` renders the file again (about 7 minutes). The narration text is in `src/demo/team/narration.json`. After changing it, run `npm run narrate` (needs `ELEVENLABS_API_KEY` in `.env.local`, set with `scripts/set-elevenlabs-key.ps1`): it makes only the changed chapters again and writes their lengths to `src/demo/team/audio.json`, and the timeline follows. Only the narration text is sent to ElevenLabs.

**The slides and the submission:** present from `docs/HamsRound-presentation.pptx`: only the template's 4 slides, 7 minutes, so 3 are left for questions in the 10. The speaker notes say who presents which. The supporting material (screenshots, code, evaluation, links) is in `docs/HamsRound-supporting-material.pptx` and is not presented. Gradescope gets one file, `docs/HamsRound-submission.pdf`: the 4 slides, then the supporting pages. Put the real link in place of `[live site link]` and the QR code in both .pptx files, then make the PDF again with `powershell -ExecutionPolicy Bypass -File scripts\export-submission.ps1` (it uses PowerPoint and warns if a placeholder is left). The screenshots come from `docs/screenshots/`, made from the real app with `npx playwright test -c scripts/screenshots` (after `npm run build`). They use the local rewriter, so Ali's question shows as one line instead of the AI's two.

**Evidence** (from `npm run eval`, in `eval/results/`):

| Mixing (lecture 13 metrics), a vote every 5 min | Batch size b | P_link = 1/b | A = 1 − 1/N |
|---|---|---|---|
| 40 students, active | 12.0 (the cap per vote) | 0.08 | 0.92 |
| 40 students, normal | 9.0 | 0.12 | 0.88 |
| 20 students, quiet | 3.3 | 0.31 | 0.69 (never alone; Start vote refused about 2 times first) |

The keep-back makes each batch a little smaller (10.1 → 9.0 in the normal class), but the batch now mixes questions from different rounds, which the per-batch P_link doesn't count: the writer can be anyone who asked in this round or an earlier one.

| DP approval (ε = 1) | 20% truly agree | 80% truly agree |
|---|---|---|
| 30 voters | approved 7% of the time | approved 92% of the time |
| 100 voters | 0% | 100% |

- Authorship test: a style classifier finds the writer 95% of the time before rewording and 61% after (synthetic writers; chance is 12.5%).
- 162 unit tests and the browser tests pass. One test checks that no request leaves our own domain.

**Limitations** (say them yourselves; they show that you understand):
- **The server sees which phone sent which text** at the rewording step, so we assume an honest server. That is the lecture's "trusted intermediary" problem with the Type 0 remailer.
- **The AI provider sees the original text** (when an AI provider is configured; the built-in local rewriter doesn't send it anywhere).
- **Quiet classes wait longer:** with few questions, Start vote is refused until 3 are waiting, so a question can wait several minutes (or until the session ends, deleted unseen).
- **The refusal leaks a little:** "Not enough questions yet" tells the professor that fewer than 3 are waiting. It never says how many, and the professor can't see who asked.
- **Small classes are noisy:** with 20 voters about 1 decision in 10 is wrong. That is the privacy/utility trade-off of ε (lecture 11: "smaller ε → stronger privacy").
- **Fake phones:** one person with g phones weakens the guarantee to g·ε (group privacy, II-21).
- **ε grows with every approval:** a session with 10 approved questions has spent 11. We show the total instead of capping it, because a cap is easy to get around (start a new session) and only blocks honest use.
- **Combining questions can be wrong:** the AI may merge two questions that differ a little. It keeps the clearest wording, and only merges questions that clearly mean the same.
- **Content can still identify someone** ("as the only one who missed the lab…"). The app flags it but can't guarantee anything.

## Likely questions and short answers

The full list for practice is `docs/HamsRound-likely-questions.pdf` (16 key questions with short answers, and who usually answers each). The ones below are the short version.

- **"Why not just encrypt the questions?"** Encryption hides the content, but here the content must be shown to the class. What we need to hide is the metadata: who and when. That is what a mix does (lecture 13).
- **"What is your ε and why?"** ε = 1 per approval decision, plus 1.0 for "~N joined". Each release is within the lecture's "typical" range (ln 2 to ln 3 ≈ 0.7–1.1 per release). A smaller ε made decisions in a 20–30 student class almost random (see `eval/results/gate-approval.md`).
- **"Why is there no ε cap per session?"** We had one (3 approvals). It hurt the class and protected nobody: a professor who wants more questions just starts a new session, and the budget starts again. A cap across sessions would need us to recognise the same student in two sessions, which breaks the unlinkability we promise. So every decision has the same small ε, and the host sees the session's total.
- **"Why can the professor pick 3, 5 or 8 per round?"** It is about screen space and lecture time, not privacy: choosing which approved questions to show is post-processing. The rest wait for the next round and are deleted if the session ends first.
- **"Does combining questions leak anything?"** It runs on the reworded text only, before the vote, and the number of askers behind a card is never shown to anyone. It changes how many cards there are, not who wrote them.
- **"Why don't you show how many agreed?"** We did at first ("~60% agree"), with Laplace noise at ε 0.3. It cost budget and, in a class of 30, was off by about ±20 points, so an approved question could show "~0% agree". Every question on the screen was approved anyway, so we show the text only: less data released, less ε spent.
- **"Why SVT and not the Laplace mechanism?"** With Laplace, every check costs ε, and the budget would allow only a few checks. SVT charges once per *approval*, so rejected questions are almost free. The building blocks are still Laplace noise and composition.
- **"Is 'at least 5 voters' a DP leak?"** It would be if it were checked on the true count: the chance of approval would jump from 0 to positive, and the ratio would be unbounded (like the forced-"Yes" coin on slide I-20). That's why it is inside the noisy test.
- **"What does the mix protect against?"** A local observer who sees when a student types and when a question appears. The batch of b questions in random order makes P_link = 1/b. Questions only leave when the professor starts a vote, never when they are written, so the time of writing doesn't point to anyone.
- **"Why does the professor start the vote, not a timer?"** A timer has to choose between waiting forever in a quiet class and letting a lone question out. With rounds, the professor picks the moment, and the rule "at least 3" is never broken. It also fits a lecture: the professor asks for questions when there is time to answer them.
- **"Can the professor see the questions the class rejected?"** No. They are deleted when the vote ends; that is the promise to the student. What the professor can do is **Stop questions** and run more votes until every waiting question has had its vote.
- **"Does the professor ever see unapproved questions?"** No. The professor's screen only receives approved questions; the server API has no field for the others. Rejected questions and all votes are deleted when the vote ends.
- **"What if the server is malicious?"** Out of scope. We assume honest-but-curious, like the honest mix in the lecture. A fix would be a mix cascade run by independent parties, or a TEE.

## What not to claim

- Don't say "nobody, not even the server, can know who asked". The server sees the text with the device at the rewording step.
- Don't say the noise is "the Laplace from the slides" without "integer version". If asked, it is the discrete Laplace (two-sided geometric), the same idea for integer counts.
- Don't use "unobservability" or "n−1 attack" unless you can explain them. They are not in the lecture slides.

## Supporting material for the PDF (after the slides)

- Screenshots: setup screen, phone privacy check, waiting screen, vote list, projector with approved questions.
- Code snippets (short):
  - `approvalQuery` in `src/lib/session/gate.ts`
  - `selectBatch` in `src/lib/mix/pool.ts` and `startVote` in `src/lib/session/gate.ts`
  - `aboveThreshold` in `src/lib/privacy/svt.ts`
  - `discreteLaplace` in `src/lib/privacy/noise.ts`
- The two evaluation tables above (from `eval/results/`).
- Links: the app and the repository.

## Old material to update first

`docs/HushRound-course-topics-report.pdf` describes features that were removed (After class, Presentations, Class Voice, l-diversity). It also uses old numbers (5 approvals, a 3-minute vote). Don't submit it as it is.
