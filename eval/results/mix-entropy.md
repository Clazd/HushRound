# Mixing (F1, live questions)

## Timed mix (F1)

Each row: 20000 cryptographic shuffles; entropy of where one known submission lands in the released batch.

| Comments in batch (N) | Anonymity set | H (bits) | d = H / log2 N |
| --- | --- | --- | --- |
| 5 | 5 | 2.322 | 1.000 |
| 10 | 10 | 3.322 | 1.000 |
| 20 | 20 | 4.320 | 1.000 |
| 40 | 40 | 5.321 | 1.000 |
| 100 | 100 | 6.640 | 0.999 |

Added delay: a comment approved at a uniformly random moment of a 5-minute round waits until the round ends plus the 20 s "I'm done" grace period: about 170 s on average, at most 320 s. Timing tells the host nothing, because every comment appears at the same moment.

## Live questions pool mix (F21, same rule as F15)

2000 simulated 10-minute lectures per row; each student asks about once every 5 minutes; release window 60 s, at least 3 questions per release, a random part kept back each time.

- **Anonymity set**: questions in the pool when the target's question was released (any of them could be the target's).
- **Release entropy**: how uncertain an observer who SAW the student write is about which release carries the question (0 bits = always the next one).

| Class size | Mean anonymity set | Smallest set | Release entropy (bits) | Mean added delay | 95th percentile delay |
| --- | --- | --- | --- | --- | --- |
| 20 | 6.7 | 3 | 1.79 | 52 s | 150 s |
| 40 | 14.1 | 3 | 1.66 | 68 s | 210 s |
| 100 | 40.1 | 12 | 1.84 | 81 s | 210 s |

A question is never released alone (minimum set 3), and random retention spreads a question over several releases, which is what defeats "a question appeared right after she typed". The cost is delay.
