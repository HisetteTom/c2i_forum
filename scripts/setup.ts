import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, writeFileSync } from "node:fs";
import { spawn } from "bun";
import * as dotenv from "dotenv";
import { Client } from "pg";

// 1. Initialize root .env if missing
if (!existsSync(".env") && existsSync(".env.example")) {
  copyFileSync(".env.example", ".env");
  console.log("\x1b[32m%s\x1b[0m", "[Setup] Created .env from .env.example");
}

// 2. Load environment variables
dotenv.config({ path: ".env" });
dotenv.config({ path: "apps/server/.env" });

const host = process.env.POSTGRES_HOST || "127.0.0.1";
const port = process.env.POSTGRES_PORT || "5433";
const user = process.env.POSTGRES_USER || "postgres";
const password = process.env.POSTGRES_PASSWORD || "password";
const dbName = process.env.POSTGRES_DB || "c2i_forum";
const computedDbUrl = `postgresql://${user}:${encodeURIComponent(password)}@${host}:${port}/${dbName}`;

const dbUrl = process.env.DATABASE_URL || computedDbUrl;
process.env.DATABASE_URL = dbUrl;

// 3. Ensure apps/server/.env exists and has required keys
if (!existsSync("apps/server/.env")) {
  const serverEnvContent = [
    `BETTER_AUTH_SECRET=${process.env.BETTER_AUTH_SECRET || randomBytes(24).toString("hex")}`,
    `BETTER_AUTH_URL=${process.env.BETTER_AUTH_URL || "https://api.c2i-forum.localhost"}`,
    `CORS_ORIGIN=${process.env.CORS_ORIGIN || "https://c2i-forum.localhost"}`,
    ``,
    `RUSTFS_ENDPOINT=http://localhost:${process.env.RUSTFS_PORT || "9002"}`,
    `RUSTFS_ACCESS_KEY=${process.env.RUSTFS_ACCESS_KEY || "replace-with-a-rustfs-access-key"}`,
    `RUSTFS_SECRET_KEY=${process.env.RUSTFS_SECRET_KEY || "replace-with-a-rustfs-secret-key"}`,
    `RUSTFS_BUCKET=${process.env.RUSTFS_BUCKET || "c2i-forum-images"}`,
    ``,
    `DATABASE_URL=${dbUrl}`,
    ``,
  ].join("\n");
  writeFileSync("apps/server/.env", serverEnvContent);
  console.log("\x1b[32m%s\x1b[0m", "[Setup] Created apps/server/.env");
}

// 4. Ensure apps/web/.env exists
if (!existsSync("apps/web/.env")) {
  const webEnvContent = [
    `VITE_SERVER_URL=${process.env.VITE_SERVER_URL || "https://api.c2i-forum.localhost"}`,
    ``,
  ].join("\n");
  writeFileSync("apps/web/.env", webEnvContent);
  console.log("\x1b[32m%s\x1b[0m", "[Setup] Created apps/web/.env");
}

async function runCommand(command: string, args: string[], envOverrides?: Record<string, string>) {
  console.log(`\x1b[34m%s\x1b[0m`, `> ${command} ${args.join(" ")}`);
  const proc = spawn([command, ...args], {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
    env: {
      ...process.env,
      ...envOverrides,
    },
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`Command ${command} ${args.join(" ")} failed with exit code ${exitCode}`);
  }
}

async function checkCommand(command: string, args: string[]): Promise<boolean> {
  try {
    const proc = spawn([command, ...args], {
      stdout: "ignore",
      stderr: "ignore",
    });
    const exitCode = await proc.exited;
    return exitCode === 0;
  } catch {
    return false;
  }
}

async function getComposeCommand(): Promise<{ command: string; args: string[] }> {
  if (await checkCommand("docker", ["compose", "version"])) {
    return { command: "docker", args: ["compose"] };
  }
  if (await checkCommand("podman", ["compose", "version"])) {
    return { command: "podman", args: ["compose"] };
  }
  if (await checkCommand("docker-compose", ["version"])) {
    return { command: "docker-compose", args: [] };
  }
  if (await checkCommand("podman-compose", ["--version"])) {
    return { command: "podman-compose", args: [] };
  }

  const hasDocker = await checkCommand("docker", ["--version"]);
  const hasPodman = await checkCommand("podman", ["--version"]);

  if (hasPodman) {
    console.error(
      "\x1b[31m%s\x1b[0m",
      "\n[Setup Error] Podman is installed, but no compose provider was found.\n" +
        "Please install a compose provider (like 'podman-compose' or 'docker-compose') to run compose workloads.\n" +
        "On CachyOS/Arch Linux: run 'sudo pacman -S podman-compose' or 'sudo pacman -S docker-compose'.\n",
    );
    throw new Error("Podman is missing a compose provider");
  }

  if (hasDocker) {
    console.error(
      "\x1b[31m%s\x1b[0m",
      "\n[Setup Error] Docker is installed, but 'docker compose' is not available.\n" +
        "Please install the docker-compose-plugin or docker-compose.",
    );
    throw new Error("Docker compose is not available");
  }

  throw new Error("Neither Docker nor Podman compose capability was found in your PATH.");
}

async function waitForPostgres() {
  console.log(
    "\x1b[33m%s\x1b[0m",
    `[PostgreSQL] Waiting for database at ${host}:${port}/${dbName}...`,
  );

  const attempt = async (retries: number): Promise<void> => {
    let client: Client | null = null;
    try {
      client = new Client({ connectionString: dbUrl });
      await client.connect();
      await client.query("SELECT 1");
      await client.end();
      console.log("\x1b[32m%s\x1b[0m", "[PostgreSQL] Database connection verified.");
    } catch (e) {
      if (client) {
        try {
          await client.end();
        } catch {}
      }
      if (retries <= 0) {
        console.error("[PostgreSQL] Connection timed out:", e);
        throw new Error("PostgreSQL connection timed out");
      }
      console.log(`[PostgreSQL] Retrying connection... (${retries} retries left)`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return attempt(retries - 1);
    }
  };

  await attempt(15);
}

async function waitForRustfs() {
  const rustfsPort = process.env.RUSTFS_PORT || "9002";
  const healthUrl = `http://127.0.0.1:${rustfsPort}/health`;
  console.log("\x1b[33m%s\x1b[0m", `[RustFS] Checking storage health at ${healthUrl}...`);

  for (let i = 10; i >= 0; i--) {
    try {
      const res = await fetch(healthUrl);
      if (res.ok || res.status === 200) {
        console.log("\x1b[32m%s\x1b[0m", "[RustFS] Storage service is ready.");
        return;
      }
    } catch {
      // ignore until retry limit
    }
    if (i > 0) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
  console.log("\x1b[33m%s\x1b[0m", "[RustFS] Notice: Health probe timed out, continuing...");
}

async function main() {
  console.log("\x1b[36m%s\x1b[0m", "========================================");
  console.log("\x1b[36m%s\x1b[0m", "  c2i_forum Full Environment Setup      ");
  console.log("\x1b[36m%s\x1b[0m", "========================================");

  const composeCmd = await getComposeCommand();
  const engineName = composeCmd.command.includes("podman") ? "Podman" : "Docker";

  console.log(
    "\x1b[33m%s\x1b[0m",
    `[Compose] Starting ${engineName} services (postgres 18, rustfs, prometheus, grafana)...`,
  );
  await runCommand(composeCmd.command, [
    ...composeCmd.args,
    "up",
    "postgres",
    "rustfs",
    "prometheus",
    "grafana",
    "-d",
  ]);

  await waitForPostgres();
  await waitForRustfs();

  console.log("\x1b[33m%s\x1b[0m", "[Database] Syncing schema directly via Drizzle Push...");
  await runCommand("bun", ["run", "db:push", "--force"], { DATABASE_URL: dbUrl });

  console.log("\x1b[33m%s\x1b[0m", "[Seed] Seeding database with fresh dev dataset...");
  await runCommand("bun", ["run", "db:seed"], { DATABASE_URL: dbUrl });

  console.log("\x1b[32m%s\x1b[0m", "========================================");
  console.log("\x1b[32m%s\x1b[0m", " Setup complete! Run 'bun run dev' to start all dev servers.");
  console.log("\x1b[32m%s\x1b[0m", "========================================");
  process.exit(0);
}

main().catch((err) => {
  console.error("\x1b[31m%s\x1b[0m", "\nSetup failed:");
  console.error(err);
  process.exit(1);
});
