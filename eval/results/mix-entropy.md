# Mixing (live questions)

A threshold batch mix in rounds (lecture 13): students ask, the professor taps Start vote, and every waiting question (up to 12, the rest wait for the next round) goes out as one batch in a secret random order, only if at least b = 3 are waiting. A vote lasts 90 s; a refused tap is tried again 60 s later. Uses the app's own batch function, 2000 simulated 50-minute lectures per row, Poisson arrivals, the target asking at minute 3.5.

## Anonymity and latency

- **Batch size b**: questions that went out together with the target's question. They appear in a secret random order, so an observer's chance of linking the target's question is **P_link = 1/b** (slide 29), and the anonymity score is **A = 1 − 1/N** with N = b (slide 10).
- **Went out alone**: always 0%. There is no timeout: a round with fewer than b questions can't start.
- **Never went out**: the question was still waiting when the lecture ended (deleted unseen), or it was refused because 60 were already waiting. A vote carries at most 12, picked at random, so in a very busy class most questions wait several rounds; in a quiet class the cause is the b = 3 rule.
- **Refused Start vote taps**: how often the professor was told "not enough questions yet" before the target's round started.

### Professor starts a vote every 3 min

| Class | Batch size b (mean) | P_link = 1/b | A = 1 − P_link | Went out alone | Never went out (50 min) | Refused Start vote taps | Mean delay | 95th pct delay |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 11% | 0.0 | 15.6 min | 40.0 min |
| Busy: 100 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 26% | 0.0 | 16.6 min | 40.0 min |
| Normal: 40 students, one question each every 20 min | 9.2 | 0.12 | 0.88 | 0% | 0% | 0.1 | 3.9 min | 4.0 min |
| Quiet: 20 students, one question each every 50 min | 3.3 | 0.31 | 0.69 | 0% | 0% | 3.2 | 3.2 min | 9.5 min |
| Quiet: 40 students, one question each every 50 min | 4.2 | 0.26 | 0.74 | 0% | 0% | 1.0 | 2.5 min | 5.0 min |

### Professor starts a vote every 5 min

| Class | Batch size b (mean) | P_link = 1/b | A = 1 − P_link | Went out alone | Never went out (50 min) | Refused Start vote taps | Mean delay | 95th pct delay |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 20% | 0.0 | 13.3 min | 40.5 min |
| Busy: 100 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 93% | 0.0 | 16.2 min | 40.5 min |
| Normal: 40 students, one question each every 20 min | 10.1 | 0.11 | 0.89 | 0% | 0% | 0.0 | 2.0 min | 8.0 min |
| Quiet: 20 students, one question each every 50 min | 3.6 | 0.29 | 0.71 | 0% | 0% | 1.7 | 3.2 min | 9.5 min |
| Quiet: 40 students, one question each every 50 min | 5.1 | 0.22 | 0.78 | 0% | 0% | 0.2 | 1.7 min | 3.5 min |

### Professor starts a vote every 10 min

| Class | Batch size b (mean) | P_link = 1/b | A = 1 − P_link | Went out alone | Never went out (50 min) | Refused Start vote taps | Mean delay | 95th pct delay |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 38% | 0.0 | 20.2 min | 41.0 min |
| Busy: 100 students, one question each every 5 min | 12.0 | 0.08 | 0.92 | 0% | 94% | 0.0 | 20.9 min | 41.0 min |
| Normal: 40 students, one question each every 20 min | 12.0 | 0.08 | 0.92 | 0% | 14% | 0.0 | 12.2 min | 41.0 min |
| Quiet: 20 students, one question each every 50 min | 5.1 | 0.22 | 0.78 | 0% | 0% | 0.3 | 6.8 min | 8.5 min |
| Quiet: 40 students, one question each every 50 min | 8.8 | 0.12 | 0.88 | 0% | 0% | 0.0 | 6.7 min | 6.5 min |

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
