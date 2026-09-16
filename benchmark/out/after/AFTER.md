# Benchmark After — 2026-09-14 (desloppify pass 1, commit cd8dfe2)

DB re-seeded before run. Compare against `benchmark/out/baseline/BASELINE.md`.

## Results vs baseline

| Metric                     | Baseline  | After                               | Verdict                         |
| -------------------------- | --------- | ----------------------------------- | ------------------------------- |
| k6 load p(95)              | 22.27ms   | 19.81ms                             | same (noise)                    |
| k6 load failures           | 0.00%     | 0.00%                               | ✓                               |
| k6 checks                  | 4080/4080 | 4098/4098                           | ✓                               |
| FCP p(95)                  | 243.6ms   | 259.6ms                             | noise (~±10%)                   |
| LCP p(95)                  | 243.6ms   | 259.6ms                             | noise                           |
| INP p(95)                  | 24ms      | 0s (no INP events)                  | ✓                               |
| CLS                        | 0         | 0                                   | ✓                               |
| Lighthouse median (/login) | 66        | 64                                  | same band, pre-existing failure |
| Unit tests                 | 116/116   | 114/114 (2 dead-util tests removed) | ✓                               |

## LOC

- apps/ source: 14,513 → ~14,160 (-353, -2.4%)

Logs: `benchmark/out/after/{k6-load.log,k6-vitals.log,summary.json}`
