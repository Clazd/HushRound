# Mixing (live questions)

A threshold pool mix in rounds (lecture 13): students ask, the professor taps Start vote, and the waiting questions (up to 12) go out as one batch in a secret random order, only if at least b = 3 are waiting. Each waiting question is kept back for the next vote with probability p = 0.25 (at least b still go out). A vote lasts 90 s; a refused tap is tried again 60 s later. Uses the app's own batch function, 2000 simulated 50-minute lectures per row, Poisson arrivals, the target asking at minute 3.5.

## Anonymity and latency

- **Batch size b**: questions that went out together with the target's question. They appear in a secret random order, so an observer's chance of linking the target's question is **P_link = 1/b** (slide 29), and the anonymity score is **A = 1 − 1/N** with N = b (slide 10).
- **Went out alone**: always 0%. There is no timeout: a round with fewer than b questions can't start.
- **Never went out**: the question was still waiting when the lecture ended (deleted unseen), or it was refused because 60 were already waiting. A vote carries at most 12, picked at random, so in a very busy class most questions wait several rounds; in a quiet class the cause is the b = 3 rule.
- **Refused Start vote taps**: how often the professor was told "not enough questions yet" before the target's round started.

### Professor starts a vote every 3 min

| Class | Batch size b (mean) | P_link = 1/b | A = 1 − P_link | Went out alone | Never went out (50 min) | Refused Start vote taps | Mean delay | 95th pct delay |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 11% | 0.0 | 15.5 min | 40.0 min |
| Busy: 100 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 28% | 0.0 | 16.2 min | 40.0 min |
| Normal: 40 students, one question each every 20 min | 8.5 | 0.13 | 0.87 | 0% | 0% | 0.1 | 5.5 min | 13.0 min |
| Quiet: 20 students, one question each every 50 min | 3.1 | 0.32 | 0.68 | 0% | 0% | 3.3 | 3.6 min | 10.5 min |
| Quiet: 40 students, one question each every 50 min | 3.7 | 0.29 | 0.71 | 0% | 0% | 1.0 | 3.2 min | 8.5 min |

### Professor starts a vote every 5 min

| Class | Batch size b (mean) | P_link = 1/b | A = 1 − P_link | Went out alone | Never went out (50 min) | Refused Start vote taps | Mean delay | 95th pct delay |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 19% | 0.0 | 14.1 min | 40.5 min |
| Busy: 100 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 92% | 0.0 | 16.8 min | 40.5 min |
| Normal: 40 students, one question each every 20 min | 9.0 | 0.12 | 0.88 | 0% | 0% | 0.0 | 4.0 min | 14.5 min |
| Quiet: 20 students, one question each every 50 min | 3.3 | 0.31 | 0.69 | 0% | 0% | 1.6 | 3.7 min | 11.0 min |
| Quiet: 40 students, one question each every 50 min | 4.4 | 0.25 | 0.75 | 0% | 0% | 0.2 | 3.3 min | 10.0 min |

### Professor starts a vote every 10 min

| Class | Batch size b (mean) | P_link = 1/b | A = 1 − P_link | Went out alone | Never went out (50 min) | Refused Start vote taps | Mean delay | 95th pct delay |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 41% | 0.0 | 20.4 min | 41.0 min |
| Busy: 100 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 95% | 0.0 | 20.6 min | 41.0 min |
| Normal: 40 students, one question each every 20 min | 11.8 | 0.09 | 0.91 | 0% | 14% | 0.0 | 12.0 min | 29.5 min |
| Quiet: 20 students, one question each every 50 min | 4.3 | 0.26 | 0.74 | 0% | 0% | 0.3 | 9.3 min | 18.0 min |
| Quiet: 40 students, one question each every 50 min | 7.5 | 0.15 | 0.85 | 0% | 1% | 0.0 | 10.1 min | 29.5 min |

## Choosing the keep-back p

The keep-back is a value for this project, not one copied from the lecture. Its gain: a vote that **mixes rounds** holds a question written before the previous vote, so seeing who typed during a round no longer points into that round's vote. Its cost: waiting. Here the target asks at minute 13.5 and the professor starts a vote every 5 min. (In the busy class, the 12-per-vote limit already holds questions back, so p changes little there.)

| Class | Keep-back p | Vote mixes rounds | Target waited an extra round | Mean delay | 95th pct delay | Never went out (50 min) |
| --- | --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 0.00 | 100% | 72% | 14.1 min | 30.5 min | 91% |
| Busy: 40 students, one question each every 5 min | 0.10 | 100% | 63% | 13.7 min | 30.5 min | 92% |
| Busy: 40 students, one question each every 5 min | 0.25 | 100% | 69% | 13.7 min | 30.5 min | 92% |
| Busy: 40 students, one question each every 5 min | 0.40 | 100% | 78% | 14.8 min | 30.5 min | 92% |
| Busy: 40 students, one question each every 5 min | 0.50 | 100% | 66% | 14.4 min | 30.5 min | 91% |
| Normal: 40 students, one question each every 20 min | 0.00 | 64% | 24% | 6.9 min | 17.5 min | 1% |
| Normal: 40 students, one question each every 20 min | 0.10 | 88% | 28% | 7.4 min | 17.5 min | 2% |
| Normal: 40 students, one question each every 20 min | 0.25 | 97% | 38% | 8.4 min | 24.0 min | 2% |
| Normal: 40 students, one question each every 20 min | 0.40 | 99% | 46% | 9.6 min | 24.0 min | 5% |
| Normal: 40 students, one question each every 20 min | 0.50 | 99% | 50% | 10.5 min | 24.0 min | 7% |
| Quiet: 20 students, one question each every 50 min | 0.00 | 0% | 0% | 4.0 min | 9.5 min | 0% |
| Quiet: 20 students, one question each every 50 min | 0.10 | 13% | 5% | 4.4 min | 11.5 min | 0% |
| Quiet: 20 students, one question each every 50 min | 0.25 | 25% | 10% | 4.8 min | 12.5 min | 0% |
| Quiet: 20 students, one question each every 50 min | 0.40 | 32% | 15% | 5.4 min | 14.5 min | 0% |
| Quiet: 20 students, one question each every 50 min | 0.50 | 34% | 18% | 5.6 min | 16.0 min | 0% |

We use **p = 0.25**: in a normal class almost every vote mixes rounds (about 97%, against about 60% with no keep-back), for 1 to 2 minutes more waiting on average. Above it the mixing barely grows, while the waiting keeps growing and more questions are still waiting when the lecture ends (deleted unseen). In a quiet class the gain is smaller, because nothing is kept back when only b are waiting.

## Round length (slides 31–32)

With B_min = b = 3: the expected batch is E[B] = λ·R for a round of R minutes, and the smallest round that reaches b is about B_min/λ.

| Class | λ (questions / min) | E[B], round of 3 min | E[B], round of 5 min | E[B], round of 10 min | Smallest round for b questions (B_min/λ) |
| --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 8.0 | 24.0 | 40.0 | 80.0 | 0.4 min |
| Busy: 100 students, one question each every 5 min | 20.0 | 60.0 | 100.0 | 200.0 | 0.1 min |
| Normal: 40 students, one question each every 20 min | 2.0 | 6.0 | 10.0 | 20.0 | 1.5 min |
| Quiet: 20 students, one question each every 50 min | 0.4 | 1.2 | 2.0 | 4.0 | 7.5 min |
| Quiet: 40 students, one question each every 50 min | 0.8 | 2.4 | 4.0 | 8.0 | 3.8 min |

The professor sets the round length by tapping Start vote. In a quiet class the tap is refused until b questions are waiting, so the trade-off from the lecture (anonymity or latency) is always settled on the side of anonymity: a question waits longer, but never goes out alone.
