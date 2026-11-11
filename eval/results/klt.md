# k / l / t rules (F6, F14)

3000 synthetic classes per row. Unsafe groups: fewer than k = 5 people, or uniform (everyone in the group gave the same kind of comment). Useful groups: 8–18 people with all three kinds. Checks: k on the true AND the noisy size, l = 2 distinct kinds, t = 0.25 (ordered EMD); failing groups are merged with a neighbour, or hidden when only two groups exist.

| Groups in the question | Too-small groups never shown alone | Uniform groups never shown alone | Useful groups still shown alone |
| --- | --- | --- | --- |
| 2 | 100.0% | 100.0% | 0.0% |
| 3 | 100.0% | 100.0% | 38.2% |
| 4 | 100.0% | 100.0% | 32.9% |
| 5 | 100.0% | 100.0% | 36.7% |

Finding that changed the product: the first run checked k on the NOISY group size only, and about 4% of 2–3-person groups were shown when the noise pushed them over k. The breakdown now also requires a true size of at least k (as the comment k-threshold already did), and every unsafe group is hidden or merged. Useful groups are sometimes merged too: when a neighbour fails, the merge takes it along, and with two groups one failure hides both (so the hidden one can't be found by subtraction). That is the utility cost of the rule.
