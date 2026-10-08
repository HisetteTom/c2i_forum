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
COPY --from=build /app /app
RUN rm -rf apps/server/src apps/web apps/native packages/ui tsconfig.json vite.config.ts
EXPOSE 3000
CMD ["sh", "-c", "bun run --cwd packages/db db:migrate && exec bun run --cwd apps/server start"]
