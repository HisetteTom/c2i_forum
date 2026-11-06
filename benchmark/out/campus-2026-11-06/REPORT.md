# Benchmark — campus-2026-11-06

- Date: 2026-11-06T21:02:55.766Z
- Commit: `b87fb0b+dirty` (branch perf/optimization-session)
- Data profile: **growth** — 30971 comment, 26311 notification, 5000 ticket, 2001 user
- Stack: prod images (built server dist, nginx web) behind Caddy (prod site block), Postgres w/ prod postgresql.conf
- CPU: forum containers pinned to cores 0-3, quota-capped (server 1.0, pg 0.8, caddy 0.3, web 0.2, rustfs 0.2) ≈ prod VPS throughput; load generators on cores 8-15

## Backend — realistic load (`campus`)

- Throughput: **277.5 req/s**, errors **0.00%**, 429s: **0**, k6 thresholds: ❌ fail
- SSE notification streams: 6600 connects, **22 dropped by server before 24s** (healthy = 0)
- Read p95 (all): **765.1 ms**, write p95: **1117.5 ms**

| Endpoint | reqs | p50 ms | p95 ms | p99 ms | max ms |
|---|---:|---:|---:|---:|---:|
| GET /api/auth/get-session | 10512 | 6.4 | 670.4 | 1175.7 | 1702 |
| GET /api/forum/categories | 10512 | 5.2 | 492.3 | 786.9 | 1516 |
| GET /api/notifications | 10512 | 6.9 | 484.9 | 955.7 | 1328 |
| GET /api/tickets category | 2111 | 10.9 | 731.5 | 1174.8 | 1761 |
| GET /api/tickets feed | 10512 | 10.5 | 600.1 | 997.8 | 1709 |
| GET /api/tickets page2 | 1595 | 11.6 | 872.6 | 1350.2 | 1775 |
| GET /api/tickets search | 2565 | 13.9 | 910.3 | 1301.1 | 1848 |
| GET /api/tickets/:id | 20892 | 14.0 | 1247.7 | 1878.9 | 2422 |
| GET /api/tickets/:id/status-history | 128 | 8.2 | 729.2 | 1179.8 | 1398 |
| POST /api/tickets | 128 | 33.9 | 1009.4 | 1902.2 | 1937 |
| POST /api/tickets/:id/comments | 383 | 25.7 | 1133.8 | 1641.6 | 1992 |

### Container usage during load

| Container | CPU cap | CPU avg % | CPU p95 % | p95 % of cap | Mem max MiB |
|---|---:|---:|---:|---:|---:|
| caddy | 0.3 | 19 | 31 | 102% | 467 |
| web | 0.2 | 0 | 2 | 9% | 5 |
| server | 1 | 47 | 86 | 86% | 253 |
| postgres | 0.8 | 40 | 78 | 98% | 309 |
| rustfs | 0.2 | 0 | 2 | 9% | 49 |

### Top Postgres statements (by total time during load)

| calls | total ms | mean ms | max ms | query |
|---:|---:|---:|---:|---|
| 10500 | 6160.9 | 0.587 | 80.6 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 2563 | 5580.8 | 2.177 | 94.6 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 1203 | 3636.1 | 3.023 | 189.6 | select count(*) from "ticket" where (("ticket"."is_visible" = $1 and "ticket"."moderation_status" = $2) and "ticket"."status" <> $3) |
| 20878 | 2502.9 | 0.120 | 94.5 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 20878 | 2329.8 | 0.112 | 72.4 | select "comment"."id", "comment"."ticket_id", "comment"."author_id", "comment"."body", "comment"."is_solution", "comment"."moderation_status |
| 1223 | 1968.3 | 1.609 | 65.5 | select count(*) from "ticket" inner join "category" on "ticket"."category_id" = "category"."id" where (("ticket"."is_visible" = $1 and "tick |
| 2109 | 1415.8 | 0.671 | 62.9 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 1603 | 1379.2 | 0.860 | 41.2 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 1768 | 1139.7 | 0.645 | 62.3 | select count(*) from "ticket" where (("ticket"."is_visible" = $1 and "ticket"."moderation_status" = $2) and "ticket"."status" <> $3 and to_t |
| 24373 | 1003.4 | 0.041 | 48.3 | select "id", "expires_at", "token", "created_at", "updated_at", "ip_address", "user_agent", "user_id" from "session" where "session"."token" |
| 24373 | 891.3 | 0.037 | 41.8 | select "id", "name", "email", "role", "email_verified", "image", "created_at", "updated_at" from "user" where "user"."id" = $1 |
| 10512 | 725.0 | 0.069 | 58.4 | select "id", "recipient_id", "ticket_id", "type", "message", "read_at", "created_at" from "notification" where "notification"."recipient_id" |

## Backend — capacity ramp

Open-model ramp 5 → 400 dashboard visits/s (5 requests each), aborted when p95 > 1s or errors > 5%.

- Sustained avg: **43.2 visits/s** (222 req/s), overall p95 1023 ms, dropped iterations 1005
- Look at `k6-capacity.log` for the moment thresholds tripped (= the knee).

### Container usage during the ramp (who saturates first)

| Container | CPU cap | CPU avg % | CPU p95 % | p95 % of cap | Mem max MiB |
|---|---:|---:|---:|---:|---:|
| caddy | 0.3 | 19 | 31 | 102% | 405 |
| web | 0.2 | 0 | 2 | 9% | 7 |
| server | 1 | 54 | 92 | 92% | 240 |
| postgres | 0.8 | 38 | 77 | 96% | 297 |
| rustfs | 0.2 | 0 | 2 | 11% | 48 |
