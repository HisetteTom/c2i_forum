# Optimization Session (TEMPORARY)

> ⚠️ Temporary working note. Delete this file before anything from this branch lands on `main`.

- **Started:** 2026-11-06
- **Branch:** `perf/optimization-session`
- **Base:** `main` @ `cbab5df`

## ⛔ Do NOT merge to `main`

`main` must stay frozen for about **2 weeks (until around 2026-11-20)**.
All work stays on this branch. Don't merge it, don't open a PR into `main`, and don't rebase `main` onto it.

## Goal

Optimize both the **frontend** (`apps/web`) and the **backend** (`apps/server`, `packages/db`).

### Frontend (`apps/web`)
- [ ] Get a baseline first (`bun run lighthouse`, `bun run doctor`)
- [ ] Bundle size / code splitting / route-level lazy loading
- [ ] Hydration and render cost (animations, re-renders)
- [ ] Assets: fonts, images, caching headers, compression

### Backend (`apps/server`, `packages/db`)
- [ ] Get a baseline first (`bun run test:load`, `bun run stress`, `benchmark/`)
- [ ] Slow queries, N+1 patterns, missing indexes (Drizzle / PostgreSQL)
- [ ] Response caching and payload size
- [ ] Hono middleware overhead and auth/session lookups

## Baseline (2026-11-06, `baseline-2026-11-06`)

Full report: `benchmark/out/baseline-2026-11-06/REPORT.md`. Re-run with `bun run bench <label>`, then diff with `bun run bench:compare baseline-2026-11-06 <label>`.

- Backend, 100 concurrent users, growth data: 0 errors and 0 429s. Reads p95 ≤ 10 ms. Writes p95 45–81 ms. Server CPU averages 9%.
- Capacity: p95 passes 1 s at roughly 100–150 dashboard visits/s (≈ 500–750 req/s) on CPU sized like prod.
- Lighthouse mobile scores: public pages 88, dashboard 86, ticket detail 78. Desktop scores: 99–100.

## Optimization targets (ranked)

1. **SSE drops every 10 s.** Bun's default `idleTimeout` is 10 s and the ping runs every 25 s, so 1900 of 1900 streams were dropped. This is the most-called endpoint in prod logs.
2. **Frontend: every page ships about 322 KB of compressed JS.** Mobile LCP is 3.3 s even on static pages. Ticket detail goes up to 517 KB.
3. **Feed `count(*)` on every list request.** It's the top DB cost, at about 4× the page query.
4. Session lookups (session + user queries) on every request, even though Better Auth's cookie cache is on.
5. Better Auth limits `get-session` to 100 per 10 s per IP. Campus NAT is a risk.
6. Prod host: Traceway ClickHouse uses about 40% of a core all the time. This is outside the app.

## Before deploying this branch (after the freeze)

1. GitHub repo settings: add `secrets.TRACEWAY_SOURCEMAP_TOKEN` (a NEW token) and `vars.VITE_TRACEWAY_CONNECTION_STRING`. Revoke the old token, which is in git history.
2. Rotate the admin password that was hard-coded (`scripts/seed.ts`), if it was ever real.
3. Traceway: compose now caps it (1 CPU / 2 GB) and applies the new `tuning.xml`. `docker compose up -d traceway` restarts it. Then re-measure ClickHouse CPU on prod. The saving couldn't be reproduced on an empty local instance.
4. Optional host change: `docker/traceway/otel-agent-network-overlay.yaml`.

## Housekeeping (after the freeze, needs `main`)

- Traceway token committed in `.github/workflows/deploy.yml`.
- Admin password hard-coded in `benchmark/runner.ts` / `run-baseline.ts` / `scripts/seed.ts`.
- `.oxlintrc.json` references `tools/oxlint/anti-slop`, which isn't in the repo, so the pre-commit hook fails on a fresh clone.

## Log

Full diff: `benchmark/out/after-2026-11-06/COMPARE-baseline-2026-11-06.md`

| Date | Area | Change | Before | After |
|------|------|--------|--------|-------|
| 2026-11-06 | web | Preloaded entry JS+CSS (gzip) | 300 kB | 197 kB |
| 2026-11-06 | web | Lighthouse mobile: home/login/about/legal | 88 | 94–95 |
| 2026-11-06 | web | Lighthouse mobile: dashboard | 86 | 90 |
| 2026-11-06 | web | Lighthouse mobile: ticket detail (LCP) | 78 (4.38 s) | 92 (2.99 s) |
| 2026-11-06 | api | SSE streams dropped by server | 1900/1900 | 0/900 |
| 2026-11-06 | api | POST ticket / comment p95 | 81 / 45 ms | 40 / 17 ms |
| 2026-11-06 | api | Feed count(*) DB time during load | 2097 ms | 260 ms |
| 2026-11-06 | api | Capacity (avg visits/s before p95 > 1 s) | 48 | 65 |
| 2026-11-06 | api | Read p95 | 8.1 ms | 8.1 ms (unchanged, already fast) |

### 1000-user "campus" run (2026-11-06 evening) — ⚠️ not comparable

`bun run bench --mode=campus --sessions=1000 --skip=lighthouse` (1000 concurrent
users, 600 SSE tabs, 120 writes/min). Both runs happened while another job
(stockfish/rookbot/rustc, host load ≈ 28 on 32 threads) was using the bench's
pinned cores, so absolute numbers are inflated. What they still show:

- Caddy (0.3-core cap) is the first container at 100% of its cap, then Postgres (0.8), then the server (1.0).
  Caddy's 0.3 cap is a bench guess; on prod it is uncapped and shares 4 vCPU.
- RAM at 1000 users: caddy ≈ 470–520 MiB (open SSE connections), server ≈ 250–290, postgres ≈ 310–330.
- The public ticket-count cache was being cleared by every comment POST and had
  no single-flight: 1203 count(*) calls in 4 min instead of ~50. Fixed (comments
  no longer clear it; concurrent misses share one query), test in
  `apps/server/src/tests/ticket-count-cache.test.ts`. After the fix the count
  query left the top-10 statements.
- `bench.ts` now records host load and flags busy runs, samples container CPU
  during the capacity ramp, and shows CPU as % of each container's cap.

Re-run on a quiet host before quoting any campus numbers.
