# syntax=docker/dockerfile:1
ARG NODE_VERSION=24-alpine
ARG BUN_VERSION=1
ARG NGINX_VERSION=alpine

FROM oven/bun:${BUN_VERSION} AS bun-source

FROM node:${NODE_VERSION} AS builder
COPY --from=bun-source /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
ENV SKIP_ENV_VALIDATION=1
ENV NODE_ENV=production

COPY . .
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile

ARG VITE_SERVER_URL=https://forum.c2i.club
ENV VITE_SERVER_URL=${VITE_SERVER_URL}
RUN cd apps/web && bun run build

FROM nginx:${NGINX_VERSION} AS runner
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
