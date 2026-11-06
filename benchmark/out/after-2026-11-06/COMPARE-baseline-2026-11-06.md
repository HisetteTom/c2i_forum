# baseline-2026-11-06 → after-2026-11-06

- before: `bb23daa` 2026-11-06T10:44:20.562Z
- after:  `5ff6d32` 2026-11-06T11:43:38.254Z

## API p95 (ms)

| Endpoint | before | after | Δ |
|---|---:|---:|---|
| GET /api/auth/get-session | 3.5 | 3.8 | 9% (noise) |
| GET /api/forum/categories | 2.7 | 2.2 | -18% ✅ |
| GET /api/notifications | 3.7 | 3.9 | 7% (noise) |
| GET /api/tickets category | 7.7 | 8.5 | 10% (noise) |
| GET /api/tickets feed | 7.2 | 7.5 | 5% (noise) |
| GET /api/tickets page2 | 9.9 | 8.4 | -15% ✅ |
| GET /api/tickets search | 8.5 | 10.4 | +22% ❌ |
| GET /api/tickets/:id | 9.5 | 9.0 | -5% (noise) |
| GET /api/tickets/:id/status-history | 5.4 | 5.8 | 8% (noise) |
| POST /api/tickets | 81.3 | 40.4 | -50% ✅ |
| POST /api/tickets/:id/comments | 45.5 | 17.3 | -62% ✅ |
| **req/s** | 37.1 | 32.5 | |
| **error %** | 0.00 | 0.00 | |

### Server CPU avg % during load

before 9 → after 8 -5% (noise)

## Capacity

visits/s: 48.3 → 65.1 +35% ✅

## Lighthouse (median)

| Page | Form | Perf | LCP s | TBT ms | JS kB |
|---|---|---|---|---|---|
| home | mobile | 88 → 94 | 3.30 → 2.71 -18% ✅ | 0 → 0 | 322 → 207 -36% ✅ |
| home | desktop | 100 → 100 | 0.64 → 0.57 -12% ✅ | 0 → 0 | 322 → 207 -36% ✅ |
| login | mobile | 88 → 94 | 3.30 → 2.71 -18% ✅ | 0 → 0 | 322 → 207 -36% ✅ |
| login | desktop | 100 → 100 | 0.64 → 0.57 -12% ✅ | 0 → 0 | 322 → 207 -36% ✅ |
| about | mobile | 88 → 95 | 3.30 → 2.60 -21% ✅ | 1 → 0 | 322 → 207 -36% ✅ |
| about | desktop | 100 → 100 | 0.64 → 0.54 -16% ✅ | 0 → 0 | 322 → 207 -36% ✅ |
| legal | mobile | 88 → 95 | 3.30 → 2.59 -22% ✅ | 2 → 0 | 324 → 209 -36% ✅ |
| legal | desktop | 100 → 100 | 0.64 → 0.57 -12% ✅ | 0 → 0 | 324 → 209 -36% ✅ |
| dashboard (student) | mobile | 86 → 90 | 3.47 → 3.16 -9% (noise) | 118 → 95 | 336 → 268 -20% ✅ |
| dashboard (student) | desktop | 100 → 100 | 0.71 → 0.64 -10% ✅ | 0 → 0 | 336 → 268 -20% ✅ |
| ticket detail (student) | mobile | 78 → 92 | 4.38 → 2.99 -32% ✅ | 65 → 35 | 517 → 275 -47% ✅ |
| ticket detail (student) | desktop | 99 → 100 | 0.81 → 0.62 -23% ✅ | 0 → 0 | 517 → 275 -47% ✅ |
| dashboard (admin) | mobile | 86 → 90 | 3.47 → 3.16 -9% (noise) | 118 → 94 | 336 → 268 -20% ✅ |
| dashboard (admin) | desktop | 100 → 100 | 0.68 → 0.64 -6% (noise) | 0 → 0 | 336 → 268 -20% ✅ |
