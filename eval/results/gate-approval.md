# Class Gate accuracy (F21)

Simulated with the product's own Sparse Vector test and release function, 4000 trials per cell. ε per decision is what the app spends: 1 under 60 students, 0.5 from 60 up (Standard level).

## How often a question is approved (threshold: 50% of voters agree)

| True agreement | 20 voters (ε 1) | 30 voters (ε 1) | 60 voters (ε 0.5) | 100 voters (ε 0.5) |
| --- | --- | --- | --- | --- |
| 10% | 9% | 4% | 4% | 0% |
| 20% | 14% | 6% | 7% | 2% |
| 30% | 22% | 14% | 15% | 6% |
| 40% | 34% | 28% | 30% | 17% |
| 50% | 50% | 48% | 50% | 49% |
| 60% | 65% | 72% | 72% | 83% |
| 70% | 76% | 86% | 86% | 94% |
| 80% | 87% | 93% | 93% | 98% |
| 90% | 91% | 97% | 97% | 100% |

![Approval rate](gate-approval.svg)

## Error of the shown "~N% agree" (ε 0.3), in percentage points

| Voters | 30% agree | 50% agree | 70% agree |
| --- | --- | --- | --- |
| 20 | ±25.8 | ±28.6 | ±27.2 |
| 30 | ±21.4 | ±22.9 | ±22.0 |
| 60 | ±11.5 | ±13.1 | ±13.5 |
| 100 | ±6.9 | ±7.7 | ±8.5 |

## What this means

- From about 30 voters, questions far from the threshold (20% or 80% agree) go the right way in roughly 9 runs out of 10 or better, and from 100 voters almost always. Questions near 50% are close to a coin flip, by design: a single vote must not decide the outcome.
- With 20 voters, roughly 1 decision in 10 goes the wrong way even far from the threshold. Small classes already get twice the ε per decision (fewer approved questions per session: about 3 instead of 5); this is the remaining cost of protecting each voter.
- The "~N% agree" is a rough guide (rounded to 5%), never an exact count: about ±25 points with 20 voters, under ±10 with 100.
