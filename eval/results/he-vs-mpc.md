# HE vs MPC, GC and PSI (F17–F20)

Machine: Node v22.23.4 on the build machine (2026-11-11). 30 votes of 5 values each (a count + 4 criteria, as in Sealed mode). For phone numbers, open `/lab` on the phone: it runs the same code in the browser.

## Encrypted tallies

| Method | Key setup (host, once) | Per vote on the device | Per vote on the server(s) | Opening the result | Bytes per vote | Correct |
| --- | --- | --- | --- | --- | --- | --- |
| Paillier HE (F17), 2048-bit key | 329 ms | 297.63 ms | 1.377 ms | 283.66 ms | 5120 | yes |
| Two-server additive shares (F18) | none | 2.55 ms | 1.749 ms | 0.03 ms | 280 | yes |

| | Paillier HE (F17) | Two-server MPC (F18) |
|---|---|---|
| Servers needed | 1 | 2 (non-colluding) |
| Who learns the total | Private-key holder (here: opened with 2 of 3 Shamir shares) | Anyone combining both noisy sums |
| Cost on a phone | Heavier (big-number maths, see above) | Very light |
| Trust assumption | Server doesn't collude with key holder | Servers don't collude with each other |
| Range check on inputs | Not solved; a sanity check discards impossible totals | Not solved; same |

## Garbled-circuit alert (F19, demo) and section compare (F20)

| Protocol | Time | Data | Correct vs plaintext |
| --- | --- | --- | --- |
| Garbled circuit, 10-bit add + compare, with 10 OTs | 78.4 ms per run | 1216 bytes of tables | 30/30 |
| DH PSI, 5 vs 5 topics (ristretto255) | 23.6 ms per side | 64 hex chars per point | 20/20 |

Exhaustive correctness checks (every 8-bit input pair for the circuit, 100 random set pairs for PSI) are in `tests/unit/mpc.test.ts` and `tests/unit/psi.test.ts`.
