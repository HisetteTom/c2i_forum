# Benchmark Baseline — 2026-09-14

Captured at clean HEAD (commit 950cea4) before LOC-reduction work.
DB freshly seeded (`bun run db:seed`, 100 tickets / 21 users).

## LOC (apps/, excluding tests, per `bun run loc`)

- Physical: 15908
- Source: 14513

## Unit tests

- 116/116 passed (25 files), duration ~70s.

## Lighthouse (`bun run lighthouse`, /login, 3 runs)

- Median performance: **66** (assert ≥90 already failing pre-work)
- Run 1: 66 — FCP 3.7s, LCP 4.0s, TBT 506ms, CLS 0
- Run 2: 73 — FCP 3.6s, LCP 3.9s, TBT 308ms, CLS 0
- Run 3: 63 — FCP 3.6s, LCP 4.0s, TBT 642ms, CLS 0
- Reports: `reports/lighthouse/2026-09-14T15-36-21Z-login-run-{1,2,3}.report.{html,json}`

## k6 load test (tests/k6/load-test.js, 50s ramp 10→25 VUs, authed)

- Exit 0 — all thresholds pass
- http_req_duration p(95): **22.27ms** (avg 11.49ms, max 57.69ms)
- http_req_failed: **0.00%** (0/2037+)
- checks: 4080/4080 (100%)
- Log: `benchmark/out/baseline/k6-load.log`

## k6 browser vitals (tests/k6/browser-vitals.js, 20s, 1 VU, preview build :4173)

- Exit 0 — all thresholds pass
- FCP p(95): **243.6ms** (target <1800)
- LCP p(95): **243.6ms** (target <2500)
- INP p(95): **24ms** (target <200)
- CLS: 0
- Log: `benchmark/out/baseline/k6-vitals.log`

## How to re-run after changes

    bun run benchmark/run-baseline.ts after   # then diff against baseline/

Requires: k6 v2.x on PATH (`~/.local/bin/k6`), Playwright chromium
(`bun run test:e2e:install`), docker postgres/rustfs up, DB seeded.

Note: k6 browser vitals must run on host k6 with Playwright chromium —
alpine chromium inside the grafana/k6 docker image silently drops
FCP/LCP/INP samples (TTFB only).
