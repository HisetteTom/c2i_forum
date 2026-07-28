FROM oven/bun:1

WORKDIR /app
ENV NODE_ENV=production

COPY package.json bun.lock ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/native/package.json apps/native/package.json
COPY packages packages
RUN bun install --frozen-lockfile --filter server

COPY apps/server apps/server
COPY tsconfig.json vite.config.ts ./
RUN bun run --cwd apps/server build

EXPOSE 3000
CMD ["sh", "-c", "bun run --cwd packages/db db:migrate && exec bun run --cwd apps/server start"]
