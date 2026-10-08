# syntax=docker/dockerfile:1
ARG BUN_VERSION=1

FROM oven/bun:${BUN_VERSION} AS base
WORKDIR /app

FROM base AS deps
COPY package.json bun.lock ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/native/package.json apps/native/package.json
COPY packages packages
RUN bun install --frozen-lockfile

FROM base AS runner
WORKDIR /app/packages/db
COPY --from=deps /app /app

EXPOSE 4983

CMD ["bun", "run", "drizzle-kit", "studio", "--host", "0.0.0.0", "--port", "4983"]
