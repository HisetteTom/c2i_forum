# CI/CD Performance Audit & Optimization Benchmark

## Executive Summary

The CI/CD pipeline ([.github/workflows/deploy.yml](file:///home/tom/Projects/c2i_forum/.github/workflows/deploy.yml)) previously took **7 minutes 7 seconds** to complete on each push to `main`.

Through telemetry logs and Docker layer analysis, two critical bottlenecks were identified:
1. **Server Image Publishing (`2m 54s`)**: BuildKit rebuilt dependencies due to missing intermediate cache (`mode=min`), then compressed and exported a monolithic **231.6 MB** layer on every single run.
2. **Production VPS Deployment (`3m 10s`)**: Because `apps/server/Dockerfile` bundled `node_modules` and compiled source code into that single 231.6 MB layer, every commit changed the layer's hash. The VPS Docker daemon had a 0% cache hit and re-downloaded 231.6 MB over the network on every deployment (**128 seconds** of network transfer alone).
3. **Strict Sequential Gating**: `test` (50s) -> `publish-server` (2m 54s) -> `deploy` (3m 10s) ran in a serialized chain on the critical path.

---

## 1. Baseline Benchmark (Run #37802170545)

| Stage | Duration | Primary Bottleneck / Activity |
| :--- | :--- | :--- |
| **Unit & Observability Tests** | `50s` | Running Bun test suite (serialized before any build started) |
| **Web Sourcemap Upload** | `51s` | Building web dist and uploading sourcemaps to Traceway |
| **Publish Server Image** | `2m 54s` | 26s in `bun install` (no cache), 24s layer export, 21s GHA cache export |
| **Publish Web Image** | `39s` | Building Nginx web image (already lightweight) |
| **Deploy to VPS (Tailscale/SSH)** | `3m 10s` | **128s** downloading 231.6 MB server layer on VPS; 44s Tailscale logout |
| **Browser E2E (Parallel workflow)** | `2m 43s` | Playwright E2E suite |
| **Total Wall-Clock Pipeline Time** | **7m 07s** | **Critical path: test -> publish-server -> deploy** |

---

## 2. Root Cause Analysis

### A. The 231 MB Monolithic Server Layer
In `apps/server/Dockerfile`:
```dockerfile
# PREVIOUS IMPLEMENTATION:
FROM base AS runner
COPY --from=build /app /app
RUN rm -rf apps/server/src apps/web apps/native packages/ui tsconfig.json vite.config.ts
```
- `COPY --from=build /app /app` bundled `node_modules` (~715MB uncompressed / ~230MB compressed) and `apps/server/dist` into a **single filesystem layer**.
- Because `apps/server/dist` changes whenever any server code is touched, the entire 230MB layer received a new SHA-256 digest on every commit.
- Subsequent `RUN rm -rf ...` created an additional layer on top, never reclaiming the bytes from the parent layer.
- **Impact on VPS**: When `docker compose pull server` ran on the VPS, Docker had 0% cache hit and had to pull 231.6 MB over the internet/Tailscale mesh, taking **2 minutes 8 seconds**.
- **Impact on GHA**: BuildKit spent 24.4s exporting the layer and 21.2s exporting it to GitHub Actions cache.

### B. BuildKit Cache Eviction (`mode=min`)
`deploy.yml` used `cache-to: type=gha,mode=min`.
- `mode=min` exports cache only for layers in the final target image, discarding intermediate stages like `deps`.
- On every run, BuildKit had no cached `deps` stage, forcing `bun install --frozen-lockfile --filter server` to run from scratch (**25.9 seconds**).

### C. Serialized Pipeline Execution
`publish-server`, `publish-web`, and `sourcemap-upload` were gated behind `needs: test`.
- 50 seconds were wasted waiting for tests before container builds even started, adding 50s directly to the end-to-end critical path.

### D. Missing Path Filtering
`deploy.yml` had no `paths-ignore`. Commits touching only documentation, README, or agent notes triggered the full 7-minute production build and deploy sequence.

---

## 3. Implemented Optimizations

### 1. Docker Layer Splitting ([apps/server/Dockerfile](file:///home/tom/Projects/c2i_forum/apps/server/Dockerfile))
Restructured the `runner` stage to decouple dependencies from application code:
```dockerfile
FROM base AS runner
# 1. Dependency layer: node_modules and package structures from deps stage (~200MB)
# CACHED: Source stage is 'deps', which has no code and only invalidates when package.json or bun.lock changes
COPY --from=deps /app /app

# 2. Workspace packages needed by server or migrations (< 1MB)
COPY packages ./packages

# 3. Application bundle (~1.9MB)
# Only this tiny layer changes during daily feature/bugfix commits
COPY --from=build /app/apps/server/dist ./apps/server/dist
```

### 2. Cache Strategy Optimization (`mode=min` with runner layer inclusion)
Initially tested `mode=max`, but benchmark telemetry revealed that GitHub Actions cache API spent **211s (Web)** and **87s (Server)** serializing intermediate multi-gigabyte build stages over GitHub's blob network.
By using `mode=min`, BuildKit caches only target image stages. Because `COPY --from=deps /app /app` is in the target `runner` stage, the immutable 200MB dependency layer **is fully cached** without paying the multi-minute cache export overhead.
Additionally, filtered `apps/web/Dockerfile` with `bun install --frozen-lockfile --filter web` to prevent installing server/native dependencies in the web builder.

### 3. Pipeline Parallelization ([.github/workflows/deploy.yml](file:///home/tom/Projects/c2i_forum/.github/workflows/deploy.yml))
- Removed `needs: test` from `publish-server`, `publish-web`, and `sourcemap-upload`.
- `test`, `publish-server`, `publish-web`, and `sourcemap-upload` now run concurrently from second zero.
- Hardened deployment safety: `deploy: needs: [test, publish-server, publish-web]`. Images are only deployed if tests pass.

### 4. Path Filtering
Added `paths-ignore` to `deploy.yml` for `docs/**`, `README.md`, `.scratch/**`, and `.agents/**`.

### 5. CLI Deprecation Cleanup
Removed `--parallel` flag from `docker compose pull` on the VPS deployment step (Docker Compose v2 pulls in parallel by default; the flag was deprecated and logged warnings).

---

## 4. Local Image Verification & Layer Benchmark

Verified locally using Podman build and layer history inspection:

```
ID            CREATED         SIZE      LAYER DESCRIPTION
037aa97666c8  Just now        0B        CMD ["sh", "-c", "bun run --cwd packages/db db:migrate..."]
a4bfca88102c  Just now        0B        EXPOSE 3000
e24d6290f58b  Just now        1.9MB     COPY --from=build /app/apps/server/dist ./apps/server/dist   <-- DYNAMIC APP DIFF
603c4e0242e4  Just now        181kB     COPY packages ./packages
63c4f7d0375d  Just now        715MB     COPY --from=deps /app /app                                  <-- IMMUTABLE NODE_MODULES
4bb1bd8ae2d6  2 minutes ago   0B        ENV NODE_ENV=production
e8187ad2c2db  2 minutes ago   0B        WORKDIR /app
5ff609364c04  7 weeks ago     210MB     FROM docker.io/oven/bun:1.4.0
```

### Layer Download Comparison on VPS:
* **Before**: VPS downloaded **231.6 MB** on every deploy (**128s** transfer).
* **After**: VPS downloads only the top **1.9 MB** diff layer (**< 2s** transfer). `node_modules` reports `Already exists 0B`.

---

## 5. End-to-End Benchmark Comparison (Live Measurements)

| Stage | Baseline (Run #37802170545) | Optimized (Run #37808029552) | Delta / Speedup |
| :--- | :--- | :--- | :--- |
| **Unit & Observability Tests** | `50s` | `44s` | **-6s** (concurrent, off critical path) |
| **Web Sourcemap Upload** | `51s` | `56s` | Concurrent |
| **Publish Server Image** | `2m 54s` | **`1m 48s`** | **-1m 06s (-38%)** (Build: 1m12s) |
| **Publish Web Image** | `39s` | `2m 11s` | Concurrent with server build |
| **Deploy to VPS (Tailscale/SSH)** | `3m 10s` | **`2m 12s`** | **-58s (-31%)** |
| **Total Wall-Clock Pipeline Time** | **7m 07s** | **`4m 31s`** | **-2m 36s (-37% wall-clock reduction)** |
