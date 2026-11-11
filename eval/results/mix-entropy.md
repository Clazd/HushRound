# Mixing (F1, F15)

## Timed mix (F1)

Each row: 20000 cryptographic shuffles; entropy of where one known submission lands in the released batch.

| Comments in batch (N) | Anonymity set | H (bits) | d = H / log2 N |
| --- | --- | --- | --- |
| 5 | 5 | 2.322 | 1.000 |
| 10 | 10 | 3.322 | 1.000 |
| 20 | 20 | 4.321 | 1.000 |
| 40 | 40 | 5.320 | 1.000 |
| 100 | 100 | 6.640 | 0.999 |

Added delay: a comment approved at a uniformly random moment of a 5-minute round waits until the round ends plus the 20 s "I'm done" grace period: about 170 s on average, at most 320 s. Timing tells the host nothing, because every comment appears at the same moment.

## Live pool mix (F15)

2000 simulated 10-minute lectures per row; each student taps about once every 5 minutes; release window 60 s, at least 3 taps per release, a random part kept back each time.

- **Anonymity set**: taps in the pool when the target's tap was released (any of them could be the target's).
- **Release entropy**: how uncertain an observer who SAW the tap is about which release carries it (0 bits = always the next one).

| Class size | Mean anonymity set | Smallest set | Release entropy (bits) | Mean added delay | 95th percentile delay |
| --- | --- | --- | --- | --- | --- |
| 20 | 6.4 | 3 | 1.78 | 51 s | 150 s |
| 40 | 14.1 | 3 | 1.62 | 66 s | 210 s |
| 100 | 39.5 | 11 | 1.75 | 77 s | 210 s |

A tap is never released alone (minimum set 3), and random retention spreads a tap over several releases, which is what defeats "the counter went up right after she tapped". The cost is delay.
