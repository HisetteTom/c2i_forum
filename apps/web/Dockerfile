# syntax=docker/dockerfile:1
ARG BUN_VERSION=1.4.0
ARG NGINX_VERSION=alpine

FROM oven/bun:${BUN_VERSION} AS builder
WORKDIR /app
ENV SKIP_ENV_VALIDATION=1
ENV NODE_ENV=production
ENV PATH="/app/node_modules/.bin:${PATH}"

COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/native/package.json apps/native/package.json
COPY packages/auth/package.json packages/auth/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/env/package.json packages/env/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

COPY packages packages
COPY apps/web apps/web
COPY tsconfig.json vite.config.ts ./

ARG VITE_SERVER_URL=https://forum.c2i.club
ENV VITE_SERVER_URL=${VITE_SERVER_URL}
ARG VITE_TRACEWAY_CONNECTION_STRING=""
ENV VITE_TRACEWAY_CONNECTION_STRING=${VITE_TRACEWAY_CONNECTION_STRING}
# Source maps are uploaded to Traceway by CI; never serve them publicly
# (they were downloadable from forum.c2i.club, exposing the full source).
RUN bun run --cwd apps/web build && find apps/web/dist -name "*.map" -delete

FROM nginx:${NGINX_VERSION} AS runner
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
