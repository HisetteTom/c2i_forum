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

## Log

| Date | Area | Change | Before | After |
|------|------|--------|--------|-------|
|      |      |        |        |       |
