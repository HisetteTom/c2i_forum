# Benchmarks

Two ways in this folder:

| | `bench.ts` (**use this**) | `runner.ts` / `run-baseline.ts` (legacy) |
|---|---|---|
| Artifacts | prod Docker images (built server `dist`, nginx SPA) behind Caddy using the prod site block | `bun src/index.ts` + `vite preview` |
| Data | `seed-bench.ts` profiles: tiny / **growth** (2k users, 5k tickets, 31k comments) / large | 100 tickets, 21 users |
| Users | 200 distinct signed-in sessions | 1 admin, so writes hit the rate limit and return 429 (counted as a pass) |
| Traffic | real SPA call pattern, think time, SSE streams, writers, capacity ramp | fixed loop, `?q=` search param (the API reads `search`) |
| CPU | forum stack pinned to 4 cores and capped to roughly prod VPS throughput; load generator on other cores | everything shares all cores |
| Frontend | Lighthouse on every route, mobile + desktop, logged in and out, median of 5 runs | 4 routes, 1–2 runs |

## Run

```bash
bun run bench <label>                 # build, start stack, seed, warm up, load, capacity, Lighthouse
bun run bench <label> --no-build      # reuse images (only when the code didn't change!)
bun run bench <label> --skip=lighthouse,capacity --mode=quick   # fast backend loop
bun run bench:compare <before> <after>
bun run bench:down
```

Output: `benchmark/out/<label>/REPORT.md`, `result.json`, raw k6 JSON, and Lighthouse HTML (gitignored).

Load modes (`--mode`): `quick` (20 users), `standard` (100 concurrent users), `peak` (300 users).
Prod on 2026-11-06 has roughly 1 concurrent user, so the modes are growth targets, not today's traffic.

## How representative is it?

- **Use it to compare before and after.** Absolute latencies are a lab estimate.
- Calibration: prod is a Contabo VPS with 4 vCPU (EPYC @2.0GHz) and 7.8 GB RAM, shared with wikiless, n8n, piwigo and Traceway. Traceway's ClickHouse uses about 40% of a core all the time. One prod core ≈ ⅓ of a local Ryzen 3950X core (`openssl speed sha256`), which is why the stack is quota-capped.
- Not modelled: real client RTT. Lighthouse mobile simulates 150ms RTT and slow 4G, so the frontend numbers include it. Also not modelled: prod's noisy neighbours.
- Ground truth for prod: Traceway web-vitals (RUM) and `extensions.pg_stat_statements` on the prod DB, read-only.

Requirements: Docker (user in the `docker` group), k6 ≥ 2, Bun 1.4, `bun run test:e2e:install`.
