# syntax=docker/dockerfile:1
ARG BUN_VERSION=1.4.0

FROM oven/bun:${BUN_VERSION} AS base
WORKDIR /app
ENV NODE_ENV=production

FROM base AS deps
COPY package.json bun.lock ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/native/package.json apps/native/package.json
COPY packages/auth/package.json packages/auth/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/env/package.json packages/env/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --filter server

FROM deps AS build
COPY packages packages
COPY apps/server apps/server
COPY tsconfig.json vite.config.ts ./
RUN bun run --cwd apps/server build

FROM base AS runner
# 1. Dependency layer: node_modules and package structures from deps stage (~200MB)
# CACHED in Docker: Source stage is 'deps' which only invalidates when package.json or bun.lock changes
COPY --from=deps /app /app

# 2. Workspace packages needed by server or migrations (< 1MB)
COPY packages ./packages

# 3. Application bundle (~1.9MB)
# Only this tiny layer changes during daily feature/bugfix commits
COPY --from=build /app/apps/server/dist ./apps/server/dist

EXPOSE 3000
CMD ["sh", "-c", "bun run --cwd packages/db db:migrate && exec bun run --cwd apps/server start"]
