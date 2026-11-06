# Benchmark — after-2026-11-06

- Date: 2026-11-06T11:43:38.254Z
- Commit: `5ff6d32` (branch perf/optimization-session)
- Data profile: **growth** — 30971 comment, 26311 notification, 5000 ticket, 2001 user
- Stack: prod images (built server dist, nginx web) behind Caddy (prod site block), Postgres w/ prod postgresql.conf
- CPU: forum containers pinned to cores 0-3, quota-capped (server 1.0, pg 0.8, caddy 0.3, web 0.2, rustfs 0.2) ≈ prod VPS throughput; load generators on cores 8-15

## Backend — realistic load (`standard`)

- Throughput: **32.5 req/s**, errors **0.00%**, 429s: **0**, k6 thresholds: ✅ pass
- SSE notification streams: 900 connects, **0 dropped by server before 24s** (healthy = 0)
- Read p95 (all): **8.1 ms**, write p95: **17.5 ms**

| Endpoint | reqs | p50 ms | p95 ms | p99 ms | max ms |
|---|---:|---:|---:|---:|---:|
| GET /api/auth/get-session | 998 | 2.5 | 3.8 | 5.8 | 64 |
| GET /api/forum/categories | 998 | 1.3 | 2.2 | 4.2 | 17 |
| GET /api/notifications | 998 | 2.2 | 3.9 | 6.9 | 80 |
| GET /api/tickets category | 186 | 6.3 | 8.5 | 10.4 | 14 |
| GET /api/tickets feed | 998 | 5.3 | 7.5 | 10.9 | 28 |
| GET /api/tickets page2 | 164 | 6.2 | 8.4 | 11.0 | 12 |
| GET /api/tickets search | 224 | 7.1 | 10.4 | 18.6 | 37 |
| GET /api/tickets/:id | 2030 | 6.3 | 9.0 | 11.4 | 58 |
| GET /api/tickets/:id/status-history | 68 | 3.0 | 5.8 | 7.6 | 8 |
| POST /api/tickets | 19 | 7.0 | 40.4 | 266.0 | 322 |
| POST /api/tickets/:id/comments | 57 | 7.7 | 17.3 | 64.9 | 69 |

### Container usage during load

| Container | CPU avg % | CPU p95 % | Mem max MiB |
|---|---:|---:|---:|
| caddy | 3 | 5 | 63 |
| web | 0 | 2 | 5 |
| server | 8 | 15 | 122 |
| postgres | 6 | 10 | 234 |
| rustfs | 0 | 2 | 50 |

### Top Postgres statements (by total time during load)

| calls | total ms | mean ms | max ms | query |
|---:|---:|---:|---:|---|
| 992 | 467.9 | 0.472 | 1.9 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 221 | 274.6 | 1.243 | 2.7 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 2015 | 222.0 | 0.110 | 0.4 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 2015 | 199.6 | 0.099 | 0.7 | select "comment"."id", "comment"."ticket_id", "comment"."author_id", "comment"."body", "comment"."is_solution", "comment"."moderation_status |
| 171 | 145.0 | 0.848 | 5.7 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 77 | 130.1 | 1.689 | 2.3 | select count(*) from "ticket" where (("ticket"."is_visible" = $1 and "ticket"."moderation_status" = $2) and "ticket"."status" <> $3) |
| 120 | 129.7 | 1.081 | 3.2 | select count(*) from "ticket" inner join "category" on "ticket"."category_id" = "category"."id" where (("ticket"."is_visible" = $1 and "tick |
| 186 | 93.6 | 0.503 | 1.0 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 2030 | 62.5 | 0.031 | 0.3 | select "id", "uploader_id", "ticket_id", "comment_id", "object_key", "original_name", "mime_type", "size", "width", "height", "status", "is_ |
| 182 | 61.0 | 0.335 | 0.6 | select count(*) from "ticket" where (("ticket"."is_visible" = $1 and "ticket"."moderation_status" = $2) and "ticket"."status" <> $3 and to_t |
| 998 | 56.0 | 0.056 | 0.2 | select "id", "recipient_id", "ticket_id", "type", "message", "read_at", "created_at" from "notification" where "notification"."recipient_id" |
| 1163 | 49.7 | 0.043 | 0.3 | select count(*) from "ticket" where ("ticket"."author_id" = $1 and not ("ticket"."is_visible" = $2 and "ticket"."moderation_status" = $3) an |

## Backend — capacity ramp

Open-model ramp 5 → 400 dashboard visits/s (5 requests each), aborted when p95 > 1s or errors > 5%.

- Sustained avg: **65.1 visits/s** (336 req/s), overall p95 1007 ms, dropped iterations 1395
- Look at `k6-capacity.log` for the moment thresholds tripped (= the knee).

## Frontend — Lighthouse (median of 5 runs)

Mobile = Lighthouse default (simulated slow 4G, 4× CPU slowdown). Desktop = `--preset=desktop`.

| Page | Form | Perf (median) | runs | FCP | LCP | TBT | CLS | SI | TTFB | JS kB | Total kB | Req |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| home | mobile | **94** | 95 94 94 94 94 | 2.18s | 2.71s | 0ms | 0.000 | 2.18s | 1ms | 207 | 335 | 25 |
| home | desktop | **100** | 100 100 100 100 100 | 0.47s | 0.57s | 0ms | 0.000 | 0.47s | 1ms | 207 | 336 | 26 |
| login | mobile | **94** | 94 94 94 94 94 | 2.18s | 2.71s | 0ms | 0.000 | 2.18s | 1ms | 207 | 335 | 24 |
| login | desktop | **100** | 100 100 100 100 100 | 0.47s | 0.57s | 0ms | 0.000 | 0.47s | 1ms | 207 | 335 | 24 |
| about | mobile | **95** | 94 94 95 95 95 | 2.11s | 2.60s | 0ms | 0.000 | 2.11s | 1ms | 207 | 335 | 25 |
| about | desktop | **100** | 100 100 100 100 100 | 0.45s | 0.54s | 0ms | 0.000 | 0.45s | 1ms | 207 | 335 | 25 |
| legal | mobile | **95** | 96 95 95 95 95 | 2.10s | 2.59s | 0ms | 0.000 | 2.10s | 1ms | 209 | 337 | 25 |
| legal | desktop | **100** | 100 100 100 100 100 | 0.47s | 0.57s | 0ms | 0.000 | 0.47s | 1ms | 209 | 337 | 25 |
| dashboard (student) | mobile | **90** | 92 90 91 90 90 | 2.34s | 3.16s | 95ms | 0.000 | 2.34s | 1ms | 268 | 399 | 36 |
| dashboard (student) | desktop | **100** | 100 100 100 100 100 | 0.48s | 0.64s | 0ms | 0.000 | 0.48s | 1ms | 268 | 399 | 36 |
| ticket detail (student) | mobile | **92** | 92 92 92 90 90 | 2.25s | 2.99s | 35ms | 0.000 | 2.25s | 1ms | 275 | 406 | 40 |
| ticket detail (student) | desktop | **100** | 100 100 100 100 100 | 0.50s | 0.62s | 0ms | 0.000 | 0.50s | 1ms | 275 | 406 | 40 |
| dashboard (admin) | mobile | **90** | 90 90 90 90 90 | 2.34s | 3.16s | 94ms | 0.000 | 2.34s | 1ms | 268 | 399 | 36 |
| dashboard (admin) | desktop | **100** | 100 100 100 100 100 | 0.48s | 0.64s | 0ms | 0.000 | 0.48s | 1ms | 268 | 399 | 36 |
