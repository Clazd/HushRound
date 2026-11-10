# HushRound — Project Plan (v3)

**Domain:** hushround.com
**Tagline:** Say it straight. Stay unseen.
**Language:** English only

> Anonymous, account-free classroom feedback. Every privacy promise is backed by a technique from the course.

---

## 0. Brand notes

- **Why the name works.** A "round" is how the product runs (timed rounds, presentation rounds). "Hush" signals that nobody is named.
- **Known weak spot.** "Hush" can read as "be quiet", which is the opposite of giving students a voice. The tagline fixes this: the point is to speak up while staying unseen. Use the tagline everywhere the name appears alone (QR screen, social posts, app icon page).
- **To do now:** register hushround.com. It was unregistered when checked on 9 Nov 2026. Also search app stores and trademark databases for "HushRound" before launch.

---

## 1. Overview

A professor (or a student presenter) opens HushRound, creates a session and shows a QR code. Students scan it and send feedback. Nobody makes an account.

What makes it different: anonymity is not just "we hide the name field". Every privacy promise maps to a specific technique from the course:

- **Anonymous Communication**: mixes, batching, padding
- **Data Anonymization**: k-anonymity applied to text
- **l-diversity and t-closeness**
- **Statistical Data Privacy**
- **Differential Privacy**
- **Privacy-Preserving Computation**: Secret Sharing, Homomorphic Encryption, MPC, Garbled Circuits, PSI

**Design rule:** simple outside, privacy inside. Students see one screen. Professors see one results page. All the protections work automatically, with nothing to configure.

---

## 2. Goals and non-goals

**Goals**
- A session starts in under 10 seconds, with no accounts for anyone.
- Seeing a comment should not let the professor work out who wrote it.
- The professor still gets honest, usable feedback.
- Everything is deleted automatically, except Sealed sessions (§8.6), which have a clear retention rule.
- Every privacy feature is justified by a course topic and comes with its limits stated.

**Non-goals (this plan)**
- Accounts, history across semesters, LMS integration
- Polls, quizzes, word clouds, gamification
- Ads, sponsors, or any third-party scripts
- Live free-text Q&A (anonymity is weakest there; live mode is taps only)
- Languages other than English

---

## 3. Use cases

| Use case | Mode | Main privacy tools |
|---|---|---|
| Feedback after a lesson ("we didn't get part X") | Timed round | Mix batching, text anonymization, k-threshold |
| During a lecture ("I'm lost", "too fast") | Live signals (taps only) | Pool mix, differential privacy |
| Peer feedback after student presentations | Presentation rounds | Mix per round, DP rubric averages |
| End-of-semester course feedback | Sealed | Secret sharing, encrypted tallies |
| Comparing two sections of the same course | Section compare | Private Set Intersection |

---

## 4. Threat model *(Topics 01–02)*

### Actors

| Actor | Wants | Assumed behaviour |
|---|---|---|
| Student (submitter) | Be heard without being identified | Honest; a few may spam or cheat |
| Host (professor / presenter) | Useful feedback | Curious about authors; not malicious by default |
| Classmates | — | May look at screens or collude with the host |
| Server operator (us) | — | Honest-but-curious (semi-honest) |
| AI provider | — | Processes text; has its own retention policy (§9) |
| Network observer | — | Sees encrypted traffic (sizes, timing), not content |

### Attacks and defences

| Attack | Example | Defence |
|---|---|---|
| Timing correlation | Host sees a student stop typing, then a comment appears | Mix batching (§8.1) |
| Length / style correlation | A long comment, slang or spelling habits give the writer away | Standard format and text normalization (§8.1, §8.2) |
| Content quasi-identifiers | "As the only one who missed the lab…" | Flag and generalize (§8.2) |
| Small groups | Only 3 people answered | k-threshold (§8.2) |
| Homogeneity in breakdowns | Everyone in "Section 02" was negative | l-diversity / t-closeness (§8.3) |
| Differencing | A counter goes from 12 to 13 right after one student taps | Batched releases and DP (§8.4, §8.5) |
| Watching who submits | Host watches who presses "Send" | Everyone taps one "I'm done" button (§8.1) |
| Curious server reading ratings | Operator inspects individual scores | Encrypted or split tallies (§8.7, §8.8) |
| Early access to end-of-term feedback | Professor reads evaluations before grades are final | Secret-shared sealing (§8.6) |
| n−1 / fake devices | Host joins with many devices to isolate one real message | Rate limits, bot check, device-count warning (partial) |

### Out of scope (stated honestly)
- A host who forces a student to show their screen.
- A malicious server that changes the code it serves.
- Classes with fewer than 5 students. HushRound warns that anonymity can't be meaningful there.

---

## 5. Terminology used in the product *(Topic 02)*

| Term | Where it applies |
|---|---|
| **Anonymity** | A submission can't be tied to a student within the anonymity set. |
| **Anonymity set** | The students whose messages were mixed in the same batch. Students see "Mixed with everyone in this round (~23 joined)." Submission counts are never shown live. |
| **Unlinkability** | A submission can't be linked to a device, to another submission, or to another session. |
| **Unobservability** | People in the room can't tell *whether* a student submitted (everyone taps the same "I'm done" button). |
| **Pseudonym** | A random per-session device token, used only for rate limits. |
| **Identifier / quasi-identifier / sensitive attribute** | Names and IDs; style, length, slang and personal details; sentiment. |
| **ε (epsilon)** | The differential-privacy budget per session. |

---

## 6. Feature map

| # | Feature | Course topic(s) | Phase |
|---|---|---|---|
| F1 | Timed mix: hold, shuffle, release together | 13 | 1 |
| F2 | Standard comment format (text "padding") | 13 | 1 |
| F3 | Everyone taps "I'm done" | 13, 02 | 1 |
| F4 | Metadata stripping and unlinkable tokens | 13, 02 | 1 |
| F5 | Text anonymization with student preview | 08 | 1 |
| F6 | k-threshold reveal | 08 | 1 |
| F7 | Class Voice: merge similar comments into one statement | 08 | 2 |
| F8 | Release pipeline: fixed views, batched updates, suppression | 10 | 1 |
| F9 | DP noisy counts and "classroom weather" | 11 | 1 |
| F10 | Live "I'm lost / Too fast" signals | 10, 11, 13 | 2 |
| F11 | Local DP (randomized response) for large lectures | 12 | 2 |
| F12 | DP rubric averages for presentations | 11 | 2 |
| F13 | Co-sign with DP counts | 11 | 2 |
| F14 | Safe breakdowns (l-diversity / t-closeness) | 09 | 2 |
| F15 | Threshold pool mix for live signals | 13 | 2 |
| F16 | Sealed sessions (Shamir 2-of-3) | 03 | 3 |
| F17 | Encrypted tallies (Paillier) | 04 | 3 |
| F18 | Two-server tally with additive shares | 05, 03 | 3 |
| F19 | "Re-explain needed?" yes/no alert | 06 | 3 (demo) |
| F20 | Section compare | 07 | 3 |

**Coverage check:** every topic from 01 to 13 is used at least once (01–02 in §4–5).

---

## 7. Product shell (minimum infrastructure)

These are not features. They are the frame the privacy features sit in.

- **Create session.** Choose mode (Timed / Live signals / Presentation rounds / Sealed), timer, and privacy level (Standard / High). Everything else has safe defaults.
- **Host key.** A random secret kept in the host's browser. It is never shown on the projected screen, because anyone holding it controls the session.
- **Join.** A rotating QR / join code (changes every ~30 s) so codes forwarded to group chats expire quickly.
- **Device token.** Random, per session, stored on the device. Used only for rate limits (one submission per round, edits allowed until the round ends). No browser fingerprinting, because that would create a linkable identifier.
- **Rate limits by token, not IP.** This works on shared campus Wi-Fi and Tor, and we don't need to store IPs.
- **Bot check** on session creation and on joining.
- **Presenter reports (Presentation rounds).** At the end of each round, the host's own device (not the projector) shows a one-time QR. The presenter scans it to get their round's report on their phone.
- **PDF export** is generated in the host's browser, so it never sits on our server.
- **Auto-expiry.** All session data expires 24 h after creation, even if the host forgets. Closing a session deletes it immediately.
- **No third-party scripts** (ads, analytics, session replay) on any page. Trackers can capture what people type before they press send.

---

## 8. Privacy features in detail

### 8.1 Anonymous Communication *(Topic 13)* — F1, F2, F3, F4, F15

**F1. Timed mix (Timed and Presentation modes)**
- Approved submissions wait in a pool until the timer ends.
- They are then shuffled (Fisher–Yates with a cryptographic RNG) and released as one batch.
- Submission times are never stored or shown. A batch has one release time.
- **No live submission counter anywhere.** A counter that ticks up when someone submits recreates the exact timing leak the mix exists to remove (the host could join as a student and watch it). Show only the noisy "~N joined" count, which changes when people join, not when they write.

**F15. Threshold pool mix (Live signals)**
- Taps are held until at least **b** have arrived (default 3) **and** at least **t** seconds have passed (default 60 s).
- At each release, a random part stays in the pool, so release timing doesn't reveal who tapped last.
- A single tap is never released alone. Leftovers merge into the final batch.

**F2. Standard comment format (padding for text)**
- Mixes pad every message to the same size. HushRound does the same with text: every comment is rewritten (§8.2) into **1–3 short bullet points, each up to ~20 words**.
- Rule: shorten or restructure; **never expand with new content.**
- The only length signal left is the number of points (1–3), which is much weaker than raw length.

**F3. Everyone taps "I'm done"**
- At the end of a round, every student taps the **same single button**, "I'm done", whether they wrote something or not. One identical gesture for everyone is stronger than two look-alike buttons.
- Each device sends one same-size final message either way. Dummies are dropped.
- **What this protects:** the host and classmates watching the room can't tell who wrote something.
- **What it doesn't fully protect:** the server and the network can still see that a device sent text to be rewritten earlier. See the limits below.

**F4. Metadata minimization and unlinkability**
- Submissions are stored **without** device token, IP, user agent or timestamp.
- Rate-limit counters (token → count) live in a separate store with no link to content.
- A new random token for every session, so nothing links across sessions.
- Server and hosting logs never record request bodies.

**Limits**
- With one server, the operator sees which device sent which text when it arrives. Unlinkability holds against the host, classmates and outside observers, not against a curious operator. This is a stated trust assumption for text. For numbers, §8.7 and §8.8 remove it.
- **n−1 attack:** fake devices can shrink the real anonymity set. Mitigations: rate limits, a bot check, and a host-side warning when joined devices exceed the expected class size.

---

### 8.2 Data Anonymization *(Topic 08)* — F5, F6, F7

Each comment is treated like a record:

| Part | Course term | Treatment |
|---|---|---|
| Names, student IDs, group names, emails | Direct identifiers | **Suppress** (remove or replace with "a classmate") |
| Unique personal details ("I was sick last week") | Quasi-identifiers (content) | **Flag to the student** and offer a **generalized** version ("for personal reasons") |
| Writing style, slang, spelling, emoji, length | Quasi-identifiers (style) | **Normalize** to neutral standard English in the standard format (F2) |
| The actual point and its severity | What must be kept | **Preserve**: never soften or add claims |

**F5. Rewrite with student preview**
1. The student writes in English.
2. The AI returns the rewritten version, a type tag, and any flags (e.g. "This mentions your group name").
3. The student sees **"Your words"** next to **"What the professor sees"** and can edit, regenerate or approve.
4. Only the approved version enters the pool. The original is dropped from memory right away and never stored.

**Rewrite rules given to the AI**
- Keep every point, at the same severity. "Worst lecture ever" becomes "This lecture didn't work for me at all", not "Could be improved."
- Add no facts, examples or opinions.
- Remove direct identifiers. Flag quasi-identifiers instead of silently deleting them.
- Output in neutral standard English, in the standard format. Fix spelling and grammar, because those habits identify people too.

**Type tags** (replaces the single "satisfaction colour"):

| Tag | Meaning |
|---|---|
| Question | Asks something |
| Confusion | Didn't understand something; the most actionable tag |
| Suggestion | Proposes a change |
| Praise | Positive |
| Concern | Negative |
| Mixed | Both praise and concern |

Questions and Confusion carry no satisfaction colour. Only Praise, Concern and Mixed feed the "classroom weather" view (F9).

**F6. k-threshold reveal (k-anonymity)**
- Results stay hidden until at least **k** approved submissions exist (default 5). The host can raise k, never lower it below 3.
- If a round ends below k, the host sees "Not enough responses to protect anonymity." The comments are deleted, and students are told so before the round ends.

**F7. Class Voice (generalization by merging)**
- Similar comments are clustered. Each cluster of at least **k_c** comments (default 3) is shown as **one class statement** with an approximate count, e.g. "The class asks: can you redo example 3? (~6)".
- Smaller clusters go into "Other comments" (rewritten and shuffled).
- Default for classes under 15: **summary only**, with no individual comments shown.

**Limits**
- Content can identify someone however it's worded. HushRound warns; it can't guarantee.
- Rewriting reduces style clues but doesn't remove them reliably for every writer (to be measured in §13).

---

### 8.3 l-diversity and t-closeness *(Topic 09)* — F14

**The problem:** k-anonymity fails when a group shares the same sensitive value. If results can be split by a context question (e.g. "Which section are you in?"), a small group where everyone is negative reveals each member's opinion. This is the *homogeneity attack*.

**F14. Safe breakdowns.** A group is shown only if all three checks pass:

| Check | Rule (defaults) |
|---|---|
| k-anonymity | Noisy group size ≥ 5 |
| Distinct l-diversity | At least 2 different sentiment levels in the group |
| t-closeness | The group's sentiment distribution is within t = 0.25 of the overall distribution (Earth Mover's Distance on the ordered scale) |

- A group that fails is merged with a neighbouring group, or hidden with the note "Too small or too uniform to show safely."
- Context questions are opt-in, **one per session**, and answered by tapping a choice, so they can't be combined into finer filters.

**Limit:** t-closeness hides exactly the "this group is very different" finding the host might want. This privacy–utility trade-off is explained in one line in the UI.

---

### 8.4 Statistical Data Privacy *(Topic 10)* — F8

**F8. One release pipeline for every number shown**

```
true value → add DP noise (§8.5) → round → suppress if noisy value < k → show as "~N"
```

- **Fixed views only (query restriction).** The host can't run custom filters or searches. The only views are: summary, Class Voice, classroom weather, and one safe breakdown.
- **Batched updates.** Numbers change only when a batch is released, never per submission. This blocks differencing ("it went up right after Sara tapped").
- **Suppression uses the noisy value.** Deciding to hide based on the *true* count would itself leak information. Using the noisy value is post-processing and costs no extra privacy.

---

### 8.5 Differential Privacy *(Topics 11–12)* — F9, F10, F11, F12, F13

DP covers the **numbers**. Text is protected by §8.1 and §8.2.

**Privacy unit:** everything one device contributes in one session.

**F9. Central DP for counts and distributions**
- Each device adds at most 1 to any count (enforced by its token), so sensitivity is 1. Release `count + Laplace(1/ε)`.
- Applies to: type-tag counts, Class Voice counts, the classroom weather (☀️ Praise / ⛅ Mixed / ⛈️ Concern), and "students joined".

**F10. Live signals**
- Each release window (F15) publishes one noisy count per signal.
- Releases per session are capped (default 10), so the total budget stays bounded (*sequential composition*).

**F12. Rubric averages (presentation rounds)**
- Scores are clamped to 1–5. Release `sum + Laplace(4/ε)`, then divide by n.
- With ε = 1 and n = 30, the average error is about ±0.13 points.

**F13. Co-sign**
- Each device may co-sign at most 3 Class Voice statements, so sensitivity is 3 and the noise is `Laplace(3/ε)`.

**F11. Local DP (randomized response) for large lectures**
- With 100 or more joined devices, each tap is randomized **on the phone before sending**. The phone reports the truth with probability p = e^ε / (1 + e^ε) and otherwise reports the opposite.
- The server never learns any true answer. The estimate is corrected with π̂ = (λ̂ − (1 − p)) / (2p − 1).
- Why only big classes: with ε = 1, the standard error is about 17 percentage points at n = 40 and about 11 at n = 100. Below 100 devices, central DP (F9) is used instead.

**Budget per session (defaults to justify in the report)**

| Release | ε |
|---|---|
| Classroom weather (final) | 0.5 |
| Tag and Class Voice counts | 0.5 |
| Live signals (10 releases × 0.1) | 1.0 |
| Co-sign counts | 0.5 |
| Each presentation round's rubric | 0.5 |
| **Hard cap per session** | **5.0**. After that, numbers are shown without updates. |

- The host sees a simple privacy level (Standard / High). High halves every ε.
- Students see "Numbers include random noise to protect individuals."

**Limits**
- Central DP trusts the server with exact values before noise is added. §8.7 / §8.8 remove that trust for tallies.
- Noise is visible in small classes, which is why every number is shown as "~N".

---

### 8.6 Secret Sharing *(Topic 03)* — F16 Sealed sessions

**The problem:** students fear end-of-semester feedback being read before grades are final.

**F16. Sealed until grades are out**
1. At creation, the host's browser generates a random session key **K**. All approved submissions are encrypted under K before storage.
2. K is split with **Shamir's Secret Sharing, 2-of-3**:
   - **Share 1:** the professor (saved on their own device)
   - **Share 2:** the class representative (scans a one-time QR at session start, on the host's own device)
   - **Share 3:** the server, released only after the "grades published" date the professor sets
3. Any 2 shares open the results:
   - **Normal path:** professor + server, after the date.
   - **Early path:** professor + class rep, only if both agree.
4. Students see the rule when they join: "Sealed until 20 Dec. Can't be opened early without your class rep."

- **Retention exception:** sealed data is kept encrypted until opened + 7 days, with a hard maximum of 60 days.
- **Limits:** the AI rewrite happens before sealing, so the AI provider sees the text (§9). Use an audited Shamir library.

---

### 8.7 Homomorphic Encryption *(Topic 04)* — F17 Encrypted tallies

**The goal:** the server adds up ratings and taps without seeing any individual value.

- Each session has a **Paillier** key pair. The public key is published with the session. The private key stays in the host's browser, or is sealed under K in Sealed sessions.
- Students' browsers encrypt their rubric scores, or a one-hot vector for multiple-choice answers.
- The server multiplies the ciphertexts, which gives an encrypted sum. Only the private-key holder decrypts it, and only totals are ever decrypted.
- **DP inside HE:** before returning the encrypted sum, the server homomorphically adds encrypted discrete Laplace (two-sided geometric) noise. The host decrypts a total that is already noisy.

**Scope:** numbers only. Free text can't be rewritten by the AI under encryption.

**Limits**
- A cheating student could encrypt 1000 instead of a score from 1 to 5. Checking the range of encrypted inputs needs techniques outside this course. Mitigations: one submission per token, and a sanity check after decryption (a total above 5n means the result is discarded and the host is warned).
- If the server and the host collude, the noise can be removed.

---

### 8.8 Multi-Party Computation *(Topics 05, 03)* — F18 Two-server tally

An alternative to F17: no key holder, but two servers that must not collude.

- Each browser splits each rating x into **additive shares**, x = s₁ + s₂ (mod p). s₁ goes to Server A, s₂ to Server B.
- Each server sums its shares and publishes only that sum. Adding the two sums gives the total.
- Each server adds half of the DP noise, so neither knows the exact total.
- **Who runs Server B?** Ideally a different party (department IT, a student club). For the course demo, a separate cloud account, clearly labelled as a demo assumption.

**F17 vs F18**

| | Paillier HE (F17) | Two-server MPC (F18) |
|---|---|---|
| Servers needed | 1 | 2 (non-colluding) |
| Who learns the total | Private-key holder | Anyone combining both sums |
| Cost on a phone | Heavier (big-number maths) | Very light |
| Trust assumption | Server doesn't collude with key holder | Servers don't collude with each other |
| Range check on inputs | Not solved in scope | Not solved in scope |

Pick one for production. Build both for the course comparison.

---

### 8.9 Garbled Circuits *(Topic 06)* — F19 "Re-explain needed?" (demo)

**The goal:** the professor learns only **yes/no** ("Over 30% are lost"), not the exact count.

- This uses the F18 setup: Server A holds share a and Server B holds share b of the "I'm lost" count.
- They run **Yao's garbled circuit** for f(a, b) = [(a + b mod 2⁸) ≥ T]: an 8-bit adder plus a comparator, which covers classes up to 255.
- A garbles the circuit. B gets its input labels by oblivious transfer and evaluates. Only the output bit is revealed.
- Evaluations are limited to once per release window, because many yes/no answers in a row leak the trend.

**Status:** a teaching demo, clearly labelled. Use a vetted library, or a small, well-tested module marked demo-only.

---

### 8.10 Private Set Intersection *(Topic 07)* — F20 Section compare

**The goal:** two professors teaching the same course learn which topics **both** sections struggled with, and nothing else.

- Each side's set is the slide or topic IDs whose confusion count passed the threshold, taken from a **shared topic list** (e.g. the syllabus slides).
- **Diffie–Hellman PSI:** each side hashes its items to a curve and raises them to its own secret exponent. The sides exchange values, raise them again, and compare.
- **Output:** only the shared items ("Both sections: Slide 14, Slide 22"). A **PSI-cardinality** option reveals only how many items are shared.
- **No accounts:** one professor creates a compare link and the other opens it. The protocol runs in both browsers; the server only relays messages.

**Limit:** the topic list is small, so a dishonest side could submit every topic to learn the other's whole set. Mitigation: each side submits at most 5 items, and both see each other's set size.

---

## 9. Data lifecycle and AI provider

| Data | Where | How long |
|---|---|---|
| Original student text | Server memory → AI provider | Dropped right after the rewrite; never stored by HushRound |
| Approved rewritten text | Session store (no token, no timestamp) | Until close or 24 h |
| Rate-limit counters | Separate store | Same as session |
| Noisy aggregates | Session store | Same as session |
| Sealed data (encrypted) | Session store | Until opened + 7 days, max 60 days |
| PDF | Host's device only | Host's choice |

**AI provider (checked Nov 2026; re-check before launch):** major AI API providers keep inputs and outputs for up to about 30 days by default for abuse monitoring, unless a zero-data-retention agreement is approved. The privacy notice must say so plainly:

> "Deleted from HushRound when the session closes. Our AI provider may keep text for up to 30 days for abuse monitoring and doesn't use it for training."

---

## 10. UI/UX plan — theme "Quiet Sky"

### 10.1 Design idea

**The idea:** your comment disappears into a calm night sky, then the whole class's sky is revealed together.

The theme shows the privacy model directly:
- **Night sky = hush.** Students write on a calm, dark screen that feels private.
- **Stars = the mix.** A submitted comment shrinks into a star and joins the others. You can't tell which star is yours.
- **Weather = the result.** At the reveal, the projector sky turns clear, cloudy or stormy, depending on the class's feedback.

### 10.2 UX principles

1. **One action per screen.** Students should be able to finish in under 60 seconds.
2. **Host gets from home to QR in 3 taps or fewer.**
3. **Trust is always visible.** The trust line ("No names · Mixed with everyone · Deleted tonight") appears on the projector and on every student screen.
4. **Honest wording only.** Say "We don't ask your name", never "100% anonymous". Approximate numbers always show "~".
5. **Calm by default, lively at the reveal.** Motion is saved for moments that carry meaning: joining the mix and the reveal.
6. **The UI must never leak.** See the privacy rules in §10.9.

### 10.3 Themes and design tokens

Two themes:
- **Night** for student phones.
- **Day** for the projector and the host's laptop, because dark screens wash out in bright lecture halls.

All text pairs below were checked against WCAG AA (normal text needs a contrast ratio of at least 4.5:1).

```css
/* NIGHT — student phones (default) */
:root[data-theme="night"] {
  --bg:             #0B1430;  /* midnight */
  --surface:        #16213F;  /* cards */
  --surface-raised: #1F2C52;  /* inputs, raised cards */
  --border-subtle:  #2C3A63;  /* decorative dividers only */
  --border-strong:  #6E7FB3;  /* input outlines (3.5:1 on input) */
  --text:           #EEF1FA;  /* 14.1:1 on surface */
  --text-muted:     #A7B0CC;  /* 7.4:1 on surface */
  --star:           #C9D3F2;  /* use at 40% opacity */
  --accent:         #F5B544;  /* amber — buttons, focus ring */
  --accent-pressed: #E09E2C;
  --on-accent:      #0B1430;  /* text on amber: 10:1 */

  --tag-praise:     #34C38F;
  --tag-concern:    #F06A6A;
  --tag-mixed:      #F5B544;
  --tag-confusion:  #7C8CFF;
  --tag-question:   #4FC3F7;
  --tag-suggestion: #B892FF;  /* all ≥ 5.2:1 on surface */
}

/* DAY — projector + host laptop */
:root[data-theme="day"] {
  --bg:             #F7F8FC;
  --surface:        #FFFFFF;
  --surface-raised: #EEF1FA;
  --border-subtle:  #D5DBEA;
  --border-strong:  #4A5578;
  --text:           #0B1430;  /* 17:1 */
  --text-muted:     #4A5578;  /* 6.9:1 */
  --accent:         #F5B544;  /* fills only, always with --on-accent text */
  --accent-text:    #9A5B00;  /* amber for text and links on light: 5.4:1 */
  --on-accent:      #0B1430;

  --tag-praise:     #17784F;
  --tag-concern:    #C23B3B;
  --tag-mixed:      #9A6A00;
  --tag-confusion:  #4A56D6;
  --tag-question:   #0A7BB0;
  --tag-suggestion: #7A4DD8;  /* all ≥ 4.7:1 on white */
}

/* Reveal skies (projector) */
--sky-clear:  linear-gradient(180deg, #6EC6FF, #FFE29A);  /* text #0B1430 */
--sky-cloudy: linear-gradient(180deg, #8A97B8, #D5DBEA);  /* text #0B1430 */
--sky-stormy: linear-gradient(180deg, #2B3350, #5A4E7C);  /* text #EEF1FA */
```

**Changes from the first draft palette**
- The light-mode accent `#C77D0A` failed contrast (3.3:1). It's replaced by `#9A5B00` for text; amber fills keep navy text.
- The bright tag colours failed on white (as low as 1.8:1), so Day mode gets darker tag variants.
- Dark-mode borders were too faint for input fields. `--border-strong` was added for those.

### 10.4 Typography, spacing, shape

| Token | Value |
|---|---|
| Heading font | **Plus Jakarta Sans**, weights 600 / 700 |
| Body font | **Inter**, weights 400 / 500; numbers use tabular figures |
| Font loading | **Self-hosted** (e.g. `next/font`). No Google Fonts CDN, because a third-party request leaks visitors' IP addresses. |
| Phone type scale | 14 / 16 / 20 / 24 / 32 px |
| Projector type scale | Body ≥ 32 px · Class Voice statements 40 px · headlines 64 px · timer 96 px. Test that it's readable from the back row. |
| Spacing | 4-pt base: 4, 8, 12, 16, 24, 32, 48 |
| Corner radius | Inputs 12 · cards 16 · buttons and chips fully round |
| Elevation | Night: surface colour steps instead of shadows. Day: one soft shadow. |
| Icons | Lucide, bundled with the app (no CDN) |

### 10.5 Components

| Component | Notes |
|---|---|
| **Primary button** | Amber fill, navy text, at least 48 px tall, full width on phones |
| **Secondary button** | Transparent with a `--border-strong` outline |
| **Trust line** | Small pill with a lock icon: "No names · Mixed with everyone · Deleted tonight" |
| **Joined counter** | "~23 joined", noisy and rounded (§8.4). Never shows submissions. |
| **Timer ring** | Circular countdown. On the projector, it's 96 px digits inside the ring. |
| **QR panel** | QR code generated in the browser, at least 45% of projector height, with the text join code under it |
| **Comment box** | Large text area with the prompt as its label and a gentle hint ("Be specific: which part, and why?") |
| **Privacy check card** | Two stacked panels: "Your words" (muted) and "What your professor sees" (highlighted) |
| **Flag banner** | Amber left border: "This mentions your group name". Buttons: [Use generic version] / [Edit] |
| **Tag chip** | Coloured dot + icon + text label. Never colour alone. |
| **Class Voice card** | The statement, a tag chip, and the count as "~6" |
| **Co-sign toggle** | "I agree" chip with a counter: "2 of 3 used" |
| **Weather hero** | Animated sky + headline ("Mostly clear — 1 storm cloud: pacing") |
| **Below-k notice** | A calm empty state: "Not enough responses to protect anonymity." |
| **I'm done button** | One identical button for every student (F3) |

### 10.6 Screens and flows

**Host (laptop, Day theme)**

| # | Screen | Contents |
|---|---|---|
| H1 | **Home** | One big "Start a round" button, 4 mode cards (Timed · Live signals · Presentations · Sealed), and the line "No sign-up. Nothing to install." |
| H2 | **Setup** | Mode, a prompt (optional, with presets like "What should I explain again?"), timer presets (2 / 5 / 10 min), privacy level (Standard / High). One screen, then Start. |
| H3 | **Projector** | 16:9 layout. Left: QR panel. Right: prompt, timer ring, "~23 joined", trust line. Host controls (pause, end early, menu) sit in a small corner menu. Nothing on screen changes when an individual student submits. |
| H4 | **Reveal** | The animated sequence (§10.7). Auto-plays when the timer ends; the host can skip it. |
| H5 | **Results** | Weather hero, Class Voice cards, "Other comments", co-sign counts (after the co-sign window), safe breakdown if on. Buttons: Export PDF, Next round, Close & delete. |
| H6 | **Below-k** | The below-k notice and a "Run another round" button. |
| H7 | **Host menu** | Opens on the host's device only, never projected. Contains the host-key backup link, presenter report QRs (presentation mode), Sealed-mode shares, and Close & delete now. |

**Student (phone, Night theme)**

| # | Screen | Contents |
|---|---|---|
| S1 | **Joined** | Scanning lands straight on the prompt. Trust line at the top and "You're in · ~23 joined". |
| S2 | **Write** | Comment box and a "Check privacy" button. The draft lives only in page memory and is cleared at "I'm done" or expiry. |
| S3 | **Privacy check** | Privacy check card, flag banners, then Approve / Edit / Try again |
| S4 | **In the mix** | The comment shrinks into a star that joins the sky. "Your comment is in the mix." Editable until the round ends. |
| S5 | **I'm done** | Same screen for everyone at round end. One button. |
| S6 | **Co-sign** | After the reveal: the Class Voice statements, each with an "I agree" chip (max 3) |
| S7 | **Live signals** | Two huge buttons, "I'm lost" and "Too fast", with a cooldown of one tap per release window. Confirmation: "Counted in the next update." |
| S8 | **Presentation rubric** | 4 ratings (clarity, content, slides, delivery) and one comment, which goes through the same privacy check |
| S9 | **States** | Round closed · session ended · offline (auto-retry; one queued send) · wrong or expired QR |

### 10.7 Motion

- **Timing:** micro 150 ms · standard 250 ms · entrances 400 ms. Easing: `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- **Join the mix (student):** on Approve, the comment card shrinks into a glowing star and drifts up into the starfield (about 800 ms).
- **Reveal (projector, about 6 s, skippable):**
  1. **0–1 s:** countdown 3 · 2 · 1
  2. **1–2 s:** face-down cards drop into a centre pile
  3. **2–3.5 s:** the cards visibly **shuffle**, making the mix-network idea visible to everyone
  4. **3.5–4.5 s:** the cards flip and fly to their Class Voice clusters
  5. **4.5–6 s:** each cluster merges into one statement card while the sky cross-fades to the weather
- **Weather loop:** gentle sun rays, drifting clouds or slow rain behind the results. Low contrast, so it never competes with the text.
- **Reduced motion:** when `prefers-reduced-motion` is set, use fades only, with no particles or shuffle.
- **Never animate a single submission on the projector.**

### 10.8 Accessibility

- WCAG 2.2 AA contrast for all text (checked in §10.3), and at least 3:1 for input outlines and focus rings.
- Tags always combine colour, an icon and a text label.
- Tap targets are at least 44 × 44 px.
- Visible focus ring: 2 px amber on Night, `--border-strong` on Day.
- Host screens work fully by keyboard.
- Layouts survive 200% text zoom.
- Screen-reader labels on every icon button. The timer announces only at 1 minute and 10 seconds left.

### 10.9 Privacy rules the UI must follow

1. **No live submission counts**, anywhere. Only "~N joined".
2. **The projector never changes because of one student's action.** It updates only at batch releases.
3. **The host key, Sealed shares and presenter-report QRs are never shown on the projector.**
4. **Drafts never go to storage beyond the page session**, and are cleared at "I'm done" or expiry.
5. **No third-party requests:** fonts, icons and QR generation are all self-hosted or done in the browser.
6. **Every number shown comes through the F8 pipeline** and is displayed as "~N".
7. **Same screens for everyone:** writers and non-writers see the same flow from S4 onward.

### 10.10 Microcopy

| Moment | Copy |
|---|---|
| Trust line | No names · Mixed with everyone · Deleted tonight |
| Student join | You're in. Your name is never asked. |
| Comment hint | Be specific: which part, and why? |
| Privacy check title | This is what your professor will see |
| Flag | This might point to you: "{phrase}". |
| In the mix | Your comment is in the mix. |
| Below k | Not enough responses to protect anonymity. |
| Noise note | Numbers include a little random noise to protect individuals. |
| Host home | No sign-up. Nothing to install. |

**Language:** English only.

---

## 11. Architecture

- **Frontend:** a mobile-first web app. The default stack is in §17.
- **Backend:** API routes. Updates use polling every 3 s for the MVP (results only change at batch releases); move to SSE later if needed.
- **Store:** an in-memory store with TTL (e.g. Redis). No long-term database and no backups of session data.
- **AI:** one small-model call per submission (rewrite, tag, flags, format) and one per round (Class Voice clustering). Request-body logging is disabled everywhere.
- **Crypto (Phase 3, in the browser):** an audited Shamir library, a big-integer Paillier library, and an elliptic-curve library for PSI. The garbled-circuit module is demo-only.
- **Randomness:** a cryptographic RNG for shuffles, noise and tokens.

**Data model (simplified)**
```
Session      { id, joinCodeSeed, hostKeyHash, mode, settings{k, kc, l, t, privacyLevel}, epsilonSpent, expiresAt }
RateCounter  { sessionId, tokenHash, submittedThisRound, cosignsUsed }   // no link to content
Pool         { sessionId, round, items[] }                               // item = { text, tag }
Batch        { sessionId, round, items[] (shuffled), releasedAt }
Aggregate    { sessionId, round, metric, noisyValue }
Sealed       { sessionId, ciphertexts[], serverShare, unsealAfter }
```

---

## 12. Roadmap

### Phase 1 — MVP
- Product shell (§7)
- F1 Timed mix
- F2 Standard comment format
- F3 Everyone taps "I'm done"
- F4 Metadata stripping
- F5 Rewrite with preview and type tags
- F6 k-threshold
- F8 Release pipeline
- F9 DP counts and classroom weather
- PDF export and auto-expiry

**Topics:** 02, 08, 10, 11, 13 · **Sub-plans:** SP0–SP4

**Done when:**
- A 30-student test session runs end to end on phones.
- No submission is stored with a token or timestamp.
- Every number shown has passed through the F8 pipeline.

### Phase 2 — Classroom-ready
- F7 Class Voice
- F13 Co-sign
- F10 Live signals
- F15 Pool mix
- F11 Local DP
- F12 DP rubric (Presentation rounds)
- F14 Safe breakdowns

**Adds topics:** 09, 12 · **Sub-plans:** SP5–SP8

### Phase 3 — Privacy Lab (advanced / demo)
- F16 Sealed sessions
- F17 Paillier tallies and F18 two-server MPC (both built, for the comparison)
- F19 Garbled-circuit alert
- F20 Section compare

**Adds topics:** 03, 04, 05, 06, 07 · **Sub-plans:** SP9–SP14

---

## 13. Evaluation plan

| What | How | Metric |
|---|---|---|
| Text anonymization (F5) | With consent, collect short writing samples from ~10 classmates. Train a simple authorship classifier (character n-grams). Test it on original vs rewritten comments. | Attribution accuracy before vs after (lower is better); meaning kept, rated 1–5 by humans |
| Mixing (F1, F15) | Simulate timed and live sessions | Anonymity set size; normalized entropy d = H / log₂N; added delay |
| DP accuracy (F9–F13) | Simulate classes of 20 / 40 / 100 at several ε | Mean absolute error vs ε; choose defaults |
| k / l / t rules (F6, F14) | Synthetic data with uniform groups | % of unsafe groups hidden; % of useful groups still shown |
| HE vs MPC (F17, F18) | Benchmarks on a mid-range phone | Time per vote; server time; correctness |
| GC (F19), PSI (F20) | Unit tests against plaintext results | Correctness; runtime |
| Real use | One pilot session in a real class | % of students who submit; host rating of usefulness 1–5 |

---

## 14. Risks and limitations

- **Tiny classes:** below 5 students, no technique gives real anonymity. HushRound says so.
- **AI sees plaintext:** rewriting needs the text. Not storing it and the retention notice reduce the risk; they don't remove it.
- **Single-server trust for text:** the operator could link arrivals to devices. Stated openly.
- **Encrypted input checks:** out of scope. A cheating voter can distort encrypted tallies; sanity checks catch the obvious cases.
- **Fake devices (n−1):** only partly mitigated.
- **Choosing ε:** too little noise is weak privacy; too much ruins the numbers in small classes. The defaults must be justified with the §13 results.
- **Writing our own crypto:** use vetted libraries. Anything hand-written is labelled demo-only.
- **Meaning drift:** the AI could soften or change criticism. Mitigated by the preview step and the rewrite rules.
- **Brand reading:** "hush" can sound like silencing. Mitigated by always pairing the name with the tagline.

---

## 15. Parked (outside the course topics)

- Abuse / tone shield (rewriting insults into respectful criticism)
- Reveal games and praise share cards
- Accounts, history, LMS integration
- Ads or sponsors
- Range proofs for encrypted votes, anonymous credentials for "enrolled students only", trusted hardware

These can come back after the course project.

---

## 16. Open decisions

1. Default k (5?) and k_c for Class Voice (3?).
2. The ε budget, and whether "High" privacy should halve it.
3. F17 (Paillier) or F18 (two-server MPC) for production.
4. Whether Sealed sessions (F16) move up to Phase 2 for end-of-semester use.
5. AI provider, and whether to apply for zero data retention.
6. Who runs Server B outside the demo.

---

## 17. Build plan for Claude Code (sub-plans)

Send these to Claude Code **one at a time, in order**. Each sub-plan is small enough for one session, ends with something you can test, and depends only on earlier ones.

### Default stack (decide once, used by every sub-plan)
- **App:** Next.js (App Router) + TypeScript, mobile-first
- **Styling:** Tailwind, mapped to the §10.3 CSS variables
- **Animation:** Framer Motion
- **Icons:** Lucide
- **Store:** Redis with TTL
- **Live updates:** polling every 3 s for the MVP. Results only change at batch releases, so polling is enough. Move to SSE later if needed.
- **AI:** one provider behind a single `rewrite()` / `cluster()` module
- **Tests:** Vitest (logic) + Playwright (flows)

### Prompt template for each sub-plan
```
Attached: hushround-plan.md (the master plan).
Implement sub-plan SP<N> only, as defined in §17 of the plan.
- Follow the stack in §17 and the design rules in §10.
- Don't build anything from later sub-plans.
- Write tests for every "Done when" item.
- At the end, list what you built, what you skipped, and any open question.
```

### Sub-plans

**SP0 — Project setup and design system**
- **Scope:**
  - Repo, stack and linting
  - §10.3 tokens as CSS variables (both themes)
  - Self-hosted fonts
  - All §10.5 components
  - A `/styleguide` page showing every component in Night and Day
- **Done when:**
  - The styleguide renders both themes.
  - The contrast pairs in §10.3 are confirmed by an automated contrast test.
  - No third-party network requests occur on any page (checked in Playwright).

**SP1 — Sessions, joining and limits** *(§7)*
- **Scope:**
  - Create session (H1, H2) and host key in the browser
  - Rotating join code + QR panel (H3)
  - Join (S1) with a device token
  - Rate limits by token and a bot check
  - Redis store with TTL, 24 h expiry, Close & delete
  - Host menu (H7) on the host device only
- **Done when:**
  - Home to QR takes 3 taps or fewer.
  - A student joins by scanning.
  - Data is gone after Close and after the TTL.
  - The host key never appears in the projector view's DOM.

**SP2 — Write, rewrite and privacy check** *(F2, F5)*
- **Scope:**
  - Screens S2 and S3
  - AI rewrite module (rules in §8.2, standard format F2, type tag, flags)
  - Approve / edit / try again
  - The original text is never stored
- **Done when:**
  - A set of 20 test comments comes back in the standard format, with tags and flags.
  - Logs and the store contain no original text (checked in tests).

**SP3 — Timed mix and "I'm done"** *(F1, F3, F4, F6)*
- **Scope:**
  - Approved items go into a pool with no token or timestamp
  - Timer end → cryptographic shuffle → one batch
  - S4 star animation, S5 single "I'm done" button with same-size dummies
  - k-threshold and the below-k state (H6)
- **Done when:**
  - Batch order is independent of submission order (statistical test).
  - Stored items have no metadata.
  - Writers and non-writers produce identical requests at "I'm done".
  - Below k, nothing is revealed.

**SP4 — Release pipeline, results, reveal and PDF** *(F8, F9)*
- **Scope:**
  - The F8 pipeline (noise → round → suppress → "~N")
  - DP counts and the ε tracker per session
  - Results screen H5 with the weather hero
  - The reveal animation (§10.7) with a reduced-motion version
  - PDF export generated in the browser
- **Done when:**
  - No number reaches the UI without passing through the pipeline.
  - The ε cap is enforced.
  - The reveal runs in about 6 s and can be skipped.
  - The PDF downloads with no server request.

✅ **MVP complete** (Phase 1). Run one pilot session in a real class before continuing.

**SP5 — Class Voice and co-sign** *(F7, F13)*
- **Scope:** AI clustering into Class Voice statements (cluster size ≥ k_c), "Other comments", S6 co-sign with a max of 3 per device, DP co-sign counts.
- **Done when:** clusters smaller than k_c never appear alone, and co-sign counts are noisy and released only after the co-sign window.

**SP6 — Live signals** *(F10, F11, F15)*
- **Scope:** S7 tap buttons, the threshold pool mix, noisy releases per window (max 10), and local DP when 100 or more devices have joined.
- **Done when:**
  - A single tap is never released alone.
  - The release count is capped.
  - Simulated local-DP accuracy matches §8.5.

**SP7 — Presentation rounds** *(F12)*
- **Scope:** rounds per presenter, S8 rubric + comment, DP rubric averages, and presenter report QRs in the host menu.
- **Done when:** each presenter's report opens only through its own one-time QR, and averages are noisy.

**SP8 — Safe breakdowns** *(F14)*
- **Scope:** one opt-in context question, and the k / l-diversity / t-closeness checks with merge or hide.
- **Done when:** synthetic uniform groups are always hidden or merged.

**SP9 — Sealed sessions** *(F16)*
- **Scope:** session key, Shamir 2-of-3 shares (professor, class rep, server after a date), the unseal flow, and the retention rule.
- **Done when:** results can't be opened with one share, and can be opened with any two.

**SP10 — Encrypted tallies (Paillier)** *(F17)*
- **Scope:** encryption in the browser, homomorphic sum on the server, encrypted noise, decryption by the host, and the sanity check.
- **Done when:** the decrypted noisy total matches the plaintext sum within the noise, and the server never handles a plaintext score.

**SP11 — Two-server MPC** *(F18)*
- **Scope:** additive shares split between two services, a sum per server, combining the sums, and split noise.
- **Done when:** each server alone sees only random-looking shares, and the combined result is correct.

**SP12 — Garbled-circuit alert (demo)** *(F19)*
- **Scope:** an 8-bit adder + comparator circuit between the two servers, oblivious transfer, and a yes/no output only.
- **Done when:** the output matches plaintext for all test cases, and it's clearly labelled as a demo.

**SP13 — Section compare (PSI)** *(F20)*
- **Scope:** compare link, Diffie–Hellman PSI in both browsers, a cap of 5 items, and a PSI-cardinality option.
- **Done when:** only the intersection (or its size) is revealed, verified against plaintext.

**SP14 — Evaluation harness** *(§13)*
- **Scope:** scripts for the authorship test, DP error curves, mix entropy, and HE vs MPC benchmarks.
- **Done when:** each produces a chart or table ready for the report.
