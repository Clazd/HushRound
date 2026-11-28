# Mixing (live questions)

## Live questions pool mix (F21)

2000 simulated 10-minute lectures per row; each student asks about once every 5 minutes; release window 60 s, at least 3 questions per release, a random part kept back each time.

- **Anonymity set**: questions in the pool when the target's question was released (any of them could be the target's).
- **Release entropy**: how uncertain an observer who SAW the student write is about which release carries the question (0 bits = always the next one).

| Class size | Mean anonymity set | Smallest set | Release entropy (bits) | Mean added delay | 95th percentile delay |
| --- | --- | --- | --- | --- | --- |
| 20 | 6.6 | 3 | 1.76 | 52 s | 150 s |
| 40 | 14.1 | 3 | 1.61 | 67 s | 210 s |
| 100 | 39.8 | 12 | 1.75 | 77 s | 210 s |

A question is never released alone (minimum set 3), and random retention spreads a question over several releases, which is what defeats "a question appeared right after she typed". The cost is delay.
