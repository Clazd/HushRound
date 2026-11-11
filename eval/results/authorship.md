# Text anonymization (F5): authorship attribution

**Data: SYNTHETIC** (64 samples from 8 made-up writers with exaggerated habits). This shows the pipeline works; the report needs real samples from ~10 consenting classmates (see the header of eval/authorship.ts).
Rewriter: `local`. Classifier: character 3-gram profiles, cosine nearest centroid, leave-one-out.

|  | Attribution accuracy | Chance level |
| --- | --- | --- |
| Original comments | 95.3% | 12.5% |
| After the privacy check | 60.9% | 12.5% |

Lower is better: the closer "after" is to chance, the less a comment's style points to its writer. Content words kept (a rough proxy for meaning, not a substitute for the human 1–5 rating): 89%.

Examples:

- *honestly the quiz questions did not match what we covered lol* → The quiz questions did not match what we covered.
- *The quiz questions did not match what we covered. Thank you!!!* → The quiz questions did not match what we covered. Thank you!
