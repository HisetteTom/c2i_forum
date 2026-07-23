# c2i_forum

This project was created with [Better-T-Stack](https://github.com/AmanVarshney01/create-better-t-stack), a modern TypeScript stack that combines React, TanStack Router, Hono, and more.

## Features

- **TypeScript** - For type safety and improved developer experience
- **TanStack Router** - File-based routing with full type safety
- **React Native** - Build mobile apps using React
- **Expo** - Tools for React Native development
- **TailwindCSS** - Utility-first CSS for rapid UI development
- **Shared UI package** - shadcn/ui primitives live in `packages/ui`
- **Hono** - Lightweight, performant server framework
- **Bun** - Runtime environment
- **Drizzle** - TypeScript-first ORM
- **PostgreSQL** - Database engine
- **Authentication** - Better-Auth
- **Husky** - Git hooks for code quality
- **Oxlint** - Oxlint + Oxfmt (linting & formatting)
- **Vite+** - Unified Vite toolchain, workspace task runner, linting, and formatting

## Getting Started

First, install the dependencies:

```bash
bun install
```

## Database Setup

This project uses PostgreSQL with Drizzle ORM. Copy `.env.example` to `.env` when using
Docker Compose, or configure `apps/server/.env` for local development.

```bash
cp .env.example .env
bun run db:start
bun run db:migrate
```

`db:migrate` is the reproducible schema path; it applies the checked-in migrations and
never creates a SQLite database. The first Admin must be established explicitly after a
Junia account exists:

```bash
curl -X POST http://localhost:3000/api/bootstrap/admin \\
  -H "x-bootstrap-token: $ADMIN_BOOTSTRAP_TOKEN" \\
  -H "content-type: application/json" \\
  -d '{"email":"admin@junia.com"}'
```

Then, run the development server:

```bash
bun run dev
```

Open [http://localhost:3001](http://localhost:3001) in your browser to see the web application.
Use the Expo Go app to run the mobile application. The API is running at
[http://localhost:3000](http://localhost:3000).

## UI Customization

React web apps in this stack share shadcn/ui primitives through `packages/ui`.

- Change design tokens and global styles in `packages/ui/src/styles/globals.css`
- Update shared primitives in `packages/ui/src/components/*`
- Adjust shadcn aliases or style config in `packages/ui/components.json` and `apps/web/components.json`

### Add more shared components

Run this from the project root to add more primitives to the shared UI package:

```bash
npx shadcn@latest add accordion dialog popover sheet table -c packages/ui
```

Import shared components like this:

```tsx
import { Button } from "@c2i_forum/ui/components/button";
```

### Add app-specific blocks

If you want to add app-specific blocks instead of shared primitives, run the shadcn CLI from `apps/web`.

## Deployment

### Docker Compose

The compose stack runs the web UI, Hono API, PostgreSQL, and RustFS. The API container
waits for healthy database/storage services, applies checked-in migrations before start,
and exposes `/healthz` (process liveness) and `/readyz` (PostgreSQL readiness).

```bash
cp .env.example .env
bun run docker:up
curl http://localhost:3000/readyz
```

- Build images: `bun run docker:build`
- Start: `bun run docker:up`
- Logs: `bun run docker:logs`
- Stop: `bun run docker:down`

Do not commit `.env`, `.env.keys`, or production credentials. The encrypted
`.env.production` file is safe to commit; its `DOTENV_PRIVATE_KEY_PRODUCTION` is not.
Keep that key in the production secret store (and later, the protected GitHub deployment
environment), then inject the encrypted values through dotenvx:

```bash
bun run docker:up:production
```

To rotate a value, decrypt and edit `.env.production` only in a trusted local shell,
then run `bun run env:encrypt:production` and commit the re-encrypted file. Never use a
`VITE_*` name for a secret: those values are embedded in the browser bundle.

RustFS is private: its endpoint, bucket, and credentials are supplied only to the API
container. Orphan quarantined Images are removed hourly in production; operators can
run the deterministic maintenance operation manually when needed:

```bash
curl -X POST http://localhost:3000/api/internal/images/cleanup \\
  -H "x-bootstrap-token: $ADMIN_BOOTSTRAP_TOKEN"
```

The MVP has no Arcjet key, CAPTCHA, AI moderation, or external profanity provider.
The native Expo client is intentionally unchanged.

## Git Hooks and Formatting

- Initialize hooks: `bun run prepare`
- Run checks: `bun run check`

## Project Structure

```
c2i_forum/
├── apps/
│   ├── web/         # Frontend application (React + TanStack Router)
│   ├── native/      # Mobile application (React Native, Expo)
│   └── server/      # Backend API (Hono)
├── packages/
│   ├── ui/          # Shared shadcn/ui components and styles
│   ├── auth/        # Authentication configuration & logic
│   └── db/          # Database schema & queries
```

## Available Scripts

- `bun run dev`: Start all applications in development mode
- `bun run build`: Build all applications
- `bun run dev:web`: Start only the web application
- `bun run dev:server`: Start only the server
- `bun run check-types`: Check TypeScript types across all apps
- `bun run dev:native`: Start the React Native/Expo development server
- `bun run db:push`: Push schema changes to database
- `bun run db:generate`: Generate database client/types
- `bun run db:migrate`: Run database migrations
- `bun run db:studio`: Open database studio UI
- `bun run check`: Run Vite+ format/lint checks and workspace TypeScript checks
- `bun run lint`: Run Vite+ lint checks
- `bun run format`: Run Vite+ formatting
- `bun run staged`: Run Vite+ checks against staged files
- `bun run docker:build`: Build the Docker Compose images
- `bun run docker:up`: Build and start the Docker Compose stack
- `bun run docker:logs`: Tail logs from the Docker Compose stack
- `bun run docker:down`: Stop the Docker Compose stack
