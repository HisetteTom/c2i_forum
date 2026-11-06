# Benchmark — baseline-2026-11-06

- Date: 2026-11-06T10:44:20.562Z
- Commit: `bb23daa` (branch perf/optimization-session)
- Data profile: **growth** — 30971 comment, 26311 notification, 5000 ticket, 2001 user
- Stack: prod images (built server dist, nginx web) behind Caddy (prod site block), Postgres w/ prod postgresql.conf
- CPU: forum containers pinned to cores 0-3, quota-capped (server 1.0, pg 0.8, caddy 0.3, web 0.2, rustfs 0.2) ≈ prod VPS throughput; load generators on cores 8-15

## Backend — realistic load (`standard`)

- Throughput: **37.1 req/s**, errors **0.00%**, 429s: **0**, k6 thresholds: ✅ pass
- SSE notification streams: 1900 connects, **1900 dropped by server before 24s** (healthy = 0)
- Read p95 (all): **8.1 ms**, write p95: **47.1 ms**

| Endpoint | reqs | p50 ms | p95 ms | p99 ms | max ms |
|---|---:|---:|---:|---:|---:|
| GET /api/auth/get-session | 1011 | 2.3 | 3.5 | 10.0 | 100 |
| GET /api/forum/categories | 1011 | 1.6 | 2.7 | 4.3 | 14 |
| GET /api/notifications | 1011 | 2.4 | 3.7 | 5.9 | 110 |
| GET /api/tickets category | 189 | 5.8 | 7.7 | 11.7 | 20 |
| GET /api/tickets feed | 1011 | 5.3 | 7.2 | 9.4 | 37 |
| GET /api/tickets page2 | 156 | 5.9 | 9.9 | 56.0 | 109 |
| GET /api/tickets search | 273 | 6.6 | 8.5 | 10.9 | 102 |
| GET /api/tickets/:id | 2013 | 6.6 | 9.5 | 18.9 | 103 |
| GET /api/tickets/:id/status-history | 80 | 3.3 | 5.4 | 12.4 | 14 |
| POST /api/tickets | 19 | 31.3 | 81.3 | 246.8 | 288 |
| POST /api/tickets/:id/comments | 57 | 20.4 | 45.5 | 51.3 | 55 |

### Container usage during load

| Container | CPU avg % | CPU p95 % | Mem max MiB |
|---|---:|---:|---:|
| caddy | 2 | 6 | 54 |
| server | 9 | 16 | 146 |
| web | 0 | 1 | 10 |
| postgres | 7 | 11 | 166 |
| rustfs | 0 | 1 | 49 |

### Top Postgres statements (by total time during load)

| calls | total ms | mean ms | max ms | query |
|---:|---:|---:|---:|---|
| 1169 | 2022.8 | 1.730 | 3.5 | select count(*) from "ticket" where ((("ticket"."is_visible" = $1 and "ticket"."moderation_status" = $2) or "ticket"."author_id" = $3) and " |
| 1004 | 504.0 | 0.502 | 2.2 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 270 | 343.3 | 1.272 | 2.5 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 1996 | 233.1 | 0.117 | 0.3 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 1996 | 209.8 | 0.105 | 0.6 | select "comment"."id", "comment"."ticket_id", "comment"."author_id", "comment"."body", "comment"."is_solution", "comment"."moderation_status |
| 187 | 201.8 | 1.079 | 1.6 | select count(*) from "ticket" inner join "category" on "ticket"."category_id" = "category"."id" where ((("ticket"."is_visible" = $1 and "tic |
| 165 | 152.4 | 0.924 | 6.4 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 187 | 97.1 | 0.519 | 1.0 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 270 | 94.1 | 0.349 | 0.7 | select count(*) from "ticket" where ((("ticket"."is_visible" = $1 and "ticket"."moderation_status" = $2) or "ticket"."author_id" = $3) and " |
| 2013 | 70.4 | 0.035 | 0.4 | select "id", "uploader_id", "ticket_id", "comment_id", "object_key", "original_name", "mime_type", "size", "width", "height", "status", "is_ |
| 1011 | 61.4 | 0.061 | 0.2 | select "id", "recipient_id", "ticket_id", "type", "message", "read_at", "created_at" from "notification" where "notification"."recipient_id" |
| 688 | 23.6 | 0.034 | 0.1 | select "id", "uploader_id", "ticket_id", "comment_id", "object_key", "original_name", "mime_type", "size", "width", "height", "status", "is_ |

## Backend — capacity ramp

Open-model ramp 5 → 400 dashboard visits/s (5 requests each), aborted when p95 > 1s or errors > 5%.

- Sustained avg: **48.3 visits/s** (251 req/s), overall p95 1068 ms, dropped iterations 597
- Look at `k6-capacity.log` for the moment thresholds tripped (= the knee).

## Frontend — Lighthouse (median of 5 runs)

Mobile = Lighthouse default (simulated slow 4G, 4× CPU slowdown). Desktop = `--preset=desktop`.

| Page | Form | Perf (median) | runs | FCP | LCP | TBT | CLS | SI | TTFB | JS kB | Total kB | Req |
|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| home | mobile | **88** | 88 88 88 88 88 | 2.78s | 3.30s | 0ms | 0.000 | 2.78s | 1ms | 322 | 450 | 15 |
| home | desktop | **100** | 100 100 100 100 100 | 0.54s | 0.64s | 0ms | 0.000 | 0.54s | 1ms | 322 | 450 | 15 |
| login | mobile | **88** | 88 88 88 88 88 | 2.78s | 3.30s | 0ms | 0.000 | 2.78s | 1ms | 322 | 450 | 14 |
| login | desktop | **100** | 100 100 100 100 100 | 0.54s | 0.64s | 0ms | 0.000 | 0.54s | 1ms | 322 | 450 | 14 |
| about | mobile | **88** | 88 88 88 88 88 | 2.78s | 3.30s | 1ms | 0.000 | 2.78s | 1ms | 322 | 450 | 15 |
| about | desktop | **100** | 100 100 100 100 100 | 0.54s | 0.64s | 0ms | 0.000 | 0.54s | 1ms | 322 | 450 | 15 |
| legal | mobile | **88** | 88 88 88 88 88 | 2.78s | 3.30s | 2ms | 0.000 | 2.78s | 1ms | 324 | 452 | 15 |
| legal | desktop | **100** | 100 100 100 100 100 | 0.54s | 0.64s | 0ms | 0.000 | 0.54s | 1ms | 324 | 452 | 15 |
| dashboard (student) | mobile | **86** | 86 86 86 86 86 | 2.78s | 3.47s | 118ms | 0.000 | 2.78s | 1ms | 336 | 466 | 24 |
| dashboard (student) | desktop | **100** | 100 100 100 100 100 | 0.57s | 0.71s | 0ms | 0.000 | 0.57s | 1ms | 336 | 466 | 24 |
| ticket detail (student) | mobile | **78** | 78 78 78 78 78 | 3.33s | 4.38s | 65ms | 0.000 | 3.33s | 1ms | 517 | 647 | 28 |
| ticket detail (student) | desktop | **99** | 99 99 99 99 99 | 0.65s | 0.81s | 0ms | 0.000 | 0.65s | 1ms | 517 | 647 | 28 |
| dashboard (admin) | mobile | **86** | 86 86 86 86 86 | 2.78s | 3.47s | 118ms | 0.000 | 2.78s | 1ms | 336 | 466 | 24 |
| dashboard (admin) | desktop | **100** | 100 100 100 100 100 | 0.54s | 0.68s | 0ms | 0.000 | 0.54s | 1ms | 336 | 466 | 24 |
