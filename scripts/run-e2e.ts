import { join } from "node:path";

const rootDirectory = join(import.meta.dir, "..");
const composeCommand = ["docker", "compose", "-f", "docker-compose.e2e.yml"];
type CommandEnvironment = Record<string, string | undefined>;

const e2eEnvironment = {
  ...process.env,
  DATABASE_URL: "postgresql://postgres:e2e-password@127.0.0.1:55432/c2i_forum_e2e",
  BETTER_AUTH_SECRET: "playwright-e2e-secret-with-at-least-32-characters",
  BETTER_AUTH_URL: "http://127.0.0.1:3100",
  CORS_ORIGIN: "http://127.0.0.1:3101",
  VITE_SERVER_URL: "http://127.0.0.1:3100",
  NODE_ENV: "test",
  PLAYWRIGHT_BROWSERS_PATH:
    process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(rootDirectory, ".cache/ms-playwright"),
} as const satisfies CommandEnvironment;

async function run(command: string[], env: CommandEnvironment = process.env) {
  console.log(`\n$ ${command.join(" ")}`);
  const process = Bun.spawn(command, {
    cwd: rootDirectory,
    env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await process.exited;
  if (exitCode !== 0) {
    throw new Error(`${command.join(" ")} exited with code ${exitCode}`);
  }
}

let databaseStarted = false;
let failure: unknown;

try {
  databaseStarted = true;
  await run([...composeCommand, "up", "-d", "--wait"]);
  await run(["bun", "run", "db:migrate"], e2eEnvironment);
  await run(["bun", "run", "scripts/seed-e2e.ts"], e2eEnvironment);
  await run(["bun", "run", "--filter", "web", "build"], e2eEnvironment);
  await run(["bunx", "playwright", "test", ...process.argv.slice(2)], e2eEnvironment);
} catch (error) {
  failure = error;
} finally {
  if (databaseStarted) {
    try {
      await run([...composeCommand, "down", "--volumes", "--remove-orphans"]);
    } catch (cleanupError) {
      failure ??= cleanupError;
    }
  }
}

if (failure) throw failure;
