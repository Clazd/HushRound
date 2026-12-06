# Class Gate accuracy (F21)

Simulated with the product's own approval query q = min(agree − τ·voters, voters − k), Sparse Vector test, 4000 trials per cell. ε = 1 per decision, k = 5.

## How often a question is approved (threshold: 50% of voters agree)

| True agreement | 20 voters | 30 voters | 60 voters | 100 voters |
| --- | --- | --- | --- | --- |
| 10% | 9% | 3% | 0% | 0% |
| 20% | 14% | 7% | 1% | 0% |
| 30% | 23% | 14% | 4% | 0% |
| 40% | 34% | 26% | 14% | 5% |
| 50% | 50% | 51% | 49% | 50% |
| 60% | 66% | 71% | 87% | 95% |
| 70% | 77% | 87% | 96% | 100% |
| 80% | 86% | 92% | 99% | 100% |
| 90% | 91% | 97% | 100% | 100% |

![Approval rate](gate-approval.svg)

## Vote privacy: can one vote be learned?

The professor knows every other vote, sees only approved or not, and guesses one student's vote. The best guess is right 1/2 + d/2 of the time, where d is the largest change one vote makes to the approval chance (worst case over all counts, 40000 trials per count). 50% is a coin flip. With a live counter the vote is always learned.

| Class | Largest change from one vote (d) | Guess right, HamsRound | Guess right, live counter |
| --- | --- | --- | --- |
| 20 voters | 8.4 points | 54% | 100% |
| 30 voters | 8.3 points | 54% | 100% |
| 60 voters | 8.5 points | 54% | 100% |

## What this means

- From about 30 voters, questions far from the threshold (20% or 80% agree) go the right way in roughly 9 runs out of 10 or better, and from 100 voters almost always. Questions near 50% are close to a coin flip, by design: a single vote must not decide the outcome.
- With 20 voters, roughly 1 decision in 10 goes the wrong way even far from the threshold. This is the cost of protecting each voter at ε = 1; a larger ε would be more accurate but protect less (lecture 12: smaller ε → more noise → stronger privacy).
