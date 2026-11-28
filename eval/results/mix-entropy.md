# Mixing (live questions)

## Live questions pool mix (threshold-or-timeout)

2000 simulated 10-minute lectures per row. Release window 60 s; at least 3 questions per release with a random part kept back; if fewer than 3 are waiting, they go out once the pool has waited 120 s.

- **Anonymity set**: questions released together with, or still waiting beside, the target's question.
- **Went out alone**: the share of runs where the target's question was released by itself (the timeout case). Then its anonymity set is only everyone who could have been typing during the wait.
- **Release entropy**: how uncertain an observer who SAW the student write is about which release carries the question (0 bits = always the next one).

| Class | Mean anonymity set | Went out alone | Release entropy (bits) | Mean added delay | 95th percentile delay |
| --- | --- | --- | --- | --- | --- |
| Busy: 40 students, one question per student every 5 min | 14.1 | 0% | 1.64 | 67 s | 210 s |
| Busy: 100 students, one question per student every 5 min | 39.4 | 0% | 1.78 | 78 s | 210 s |
| Normal: 40 students, one question per student every 20 min | 4.2 | 0% | 1.61 | 56 s | 150 s |
| Quiet: 20 students, one question per student every 50 min | 2.3 | 20% | 0.99 | 104 s | 150 s |
| Quiet: 40 students, one question per student every 50 min | 3.0 | 7% | 1.17 | 85 s | 150 s |

In an active class a question practically never goes out alone, and random retention spreads it over several releases. In a quiet class the timeout trades some of that protection for a question that still reaches the vote within about 2–3 minutes; the phone tells the student this before they send.
