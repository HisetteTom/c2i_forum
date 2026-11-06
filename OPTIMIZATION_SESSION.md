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

## Housekeeping (after the freeze, needs `main`)

- Traceway token committed in `.github/workflows/deploy.yml`.
- Admin password hard-coded in `benchmark/runner.ts` / `run-baseline.ts` / `scripts/seed.ts`.
- `.oxlintrc.json` references `tools/oxlint/anti-slop`, which isn't in the repo, so the pre-commit hook fails on a fresh clone.

## Log

| Date | Area | Change | Before | After |
|------|------|--------|--------|-------|
|      |      |        |        |       |
