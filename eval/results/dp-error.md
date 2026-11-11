# DP accuracy (F9–F13)

Simulated with the product's own release functions, 4000 trials per cell.

## Count (sensitivity 1): mean absolute error, and as % of the true count (30% of the class)

| ε | 20 students | 40 students | 100 students |
| --- | --- | --- | --- |
| 0.1 | 7.2 (121%) | 8.3 (69%) | 9.6 (32%) |
| 0.25 | 3.5 (58%) | 3.8 (32%) | 4.0 (13%) |
| 0.5 | 1.9 (31%) | 1.9 (16%) | 1.9 (6%) |
| 1 | 0.9 (14%) | 0.8 (7%) | 0.8 (3%) |
| 2 | 0.3 (5%) | 0.3 (2%) | 0.3 (1%) |

![Count error](dp-error-count.svg)

## Rubric average (scores 1–5, sensitivity 4): mean absolute error

| ε | 20 students | 40 students | 100 students |
| --- | --- | --- | --- |
| 0.1 | 1.26 | 0.88 | 0.39 |
| 0.25 | 0.75 | 0.39 | 0.16 |
| 0.5 | 0.40 | 0.20 | 0.07 |
| 1 | 0.20 | 0.10 | 0.03 |
| 2 | 0.10 | 0.04 | 0.01 |

![Average error](dp-error-average.svg)

## What this means for the defaults

- **Tag counts, Class Voice, co-sign, breakdown (ε 0.5 each):** an error of about ±2 people, small next to a 40-person class.
- **Live signals (ε 0.1 per release, the owner's choice of the strongest setting):** about ±10 people, so live numbers are a rough trend in classes under ~100. This is the price of the strongest privacy.
- **Rating averages (ε 0.5 per criterion):** about ±0.2 points in a class of 40, ±0.4 in a class of 20.
