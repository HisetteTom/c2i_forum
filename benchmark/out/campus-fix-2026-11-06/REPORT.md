# Benchmark — campus-fix-2026-11-06

- Date: 2026-11-06T21:14:24.566Z
- Commit: `b87fb0b+dirty` (branch perf/optimization-session)
- Data profile: **growth** — 30971 comment, 26311 notification, 5000 ticket, 2001 user
- Stack: prod images (built server dist, nginx web) behind Caddy (prod site block), Postgres w/ prod postgresql.conf
- CPU: forum containers pinned to cores 0-3, quota-capped (server 1.0, pg 0.8, caddy 0.3, web 0.2, rustfs 0.2) ≈ prod VPS throughput; load generators on cores 8-15

## Backend — realistic load (`campus`)

- Throughput: **240.4 req/s**, errors **0.00%**, 429s: **0**, k6 thresholds: ❌ fail
- SSE notification streams: 6600 connects, **137 dropped by server before 24s** (healthy = 0)
- Read p95 (all): **2854.0 ms**, write p95: **3969.8 ms**

| Endpoint | reqs | p50 ms | p95 ms | p99 ms | max ms |
|---|---:|---:|---:|---:|---:|
| GET /api/auth/get-session | 8991 | 71.4 | 1788.4 | 2826.7 | 3705 |
| GET /api/forum/categories | 8991 | 70.2 | 1744.3 | 2697.9 | 3289 |
| GET /api/notifications | 8991 | 97.7 | 2368.8 | 3217.5 | 4907 |
| GET /api/tickets category | 1738 | 125.8 | 2529.3 | 3481.3 | 5249 |
| GET /api/tickets feed | 8991 | 103.7 | 2512.4 | 3405.4 | 5183 |
| GET /api/tickets page2 | 1441 | 124.1 | 2373.0 | 3302.9 | 4631 |
| GET /api/tickets search | 2202 | 113.6 | 2437.8 | 3323.4 | 4688 |
| GET /api/tickets/:id | 17709 | 179.7 | 4293.5 | 5382.9 | 6264 |
| GET /api/tickets/:id/status-history | 105 | 105.9 | 3471.9 | 4716.1 | 4838 |
| POST /api/tickets | 128 | 206.1 | 4506.6 | 5683.3 | 5833 |
| POST /api/tickets/:id/comments | 382 | 152.0 | 3747.2 | 4640.7 | 5538 |

### Container usage during load

| Container | CPU cap | CPU avg % | CPU p95 % | p95 % of cap | Mem max MiB |
|---|---:|---:|---:|---:|---:|
| caddy | 0.3 | 21 | 31 | 102% | 516 |
| server | 1 | 55 | 85 | 85% | 286 |
| web | 0.2 | 0 | 2 | 11% | 6 |
| postgres | 0.8 | 40 | 70 | 88% | 334 |
| rustfs | 0.2 | 0 | 2 | 12% | 48 |

### Top Postgres statements (by total time during load)

| calls | total ms | mean ms | max ms | query |
|---:|---:|---:|---:|---|
| 8984 | 7725.4 | 0.860 | 81.0 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 2200 | 6921.7 | 3.146 | 101.4 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 17704 | 2558.5 | 0.145 | 66.5 | select "comment"."id", "comment"."ticket_id", "comment"."author_id", "comment"."body", "comment"."is_solution", "comment"."moderation_status |
| 17704 | 2540.4 | 0.143 | 31.5 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 1450 | 1861.9 | 1.284 | 61.7 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 1737 | 1599.6 | 0.921 | 88.5 | select "ticket"."id", "ticket"."title", "ticket"."body", "ticket"."author_id", "ticket"."category_id", "ticket"."status", "ticket"."assignee |
| 454 | 1210.7 | 2.667 | 47.0 | select count(*) from "ticket" inner join "category" on "ticket"."category_id" = "category"."id" where (("ticket"."is_visible" = $1 and "tick |
| 21613 | 1116.5 | 0.052 | 16.4 | select "id", "expires_at", "token", "created_at", "updated_at", "ip_address", "user_agent", "user_id" from "session" where "session"."token" |
| 21613 | 1063.0 | 0.049 | 13.8 | select "id", "name", "email", "role", "email_verified", "image", "created_at", "updated_at" from "user" where "user"."id" = $1 |
| 8991 | 837.2 | 0.093 | 37.3 | select "id", "recipient_id", "ticket_id", "type", "message", "read_at", "created_at" from "notification" where "notification"."recipient_id" |
| 17722 | 655.9 | 0.037 | 25.7 | select "id", "uploader_id", "ticket_id", "comment_id", "object_key", "original_name", "mime_type", "size", "width", "height", "status", "is_ |
| 128 | 564.2 | 4.407 | 92.4 | select count(*) from "ticket" where (("ticket"."is_visible" = $1 and "ticket"."moderation_status" = $2) and "ticket"."status" <> $3) |

## Backend — capacity ramp

Open-model ramp 5 → 400 dashboard visits/s (5 requests each), aborted when p95 > 1s or errors > 5%.

- Sustained avg: **36.5 visits/s** (188 req/s), overall p95 1043 ms, dropped iterations 534
- Look at `k6-capacity.log` for the moment thresholds tripped (= the knee).

### Container usage during the ramp (who saturates first)

| Container | CPU cap | CPU avg % | CPU p95 % | p95 % of cap | Mem max MiB |
|---|---:|---:|---:|---:|---:|
| caddy | 0.3 | 16 | 29 | 96% | 491 |
| server | 1 | 44 | 78 | 78% | 258 |
| web | 0.2 | 0 | 2 | 11% | 6 |
| postgres | 0.8 | 27 | 51 | 63% | 327 |
| rustfs | 0.2 | 0 | 2 | 11% | 47 |
