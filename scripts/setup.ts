import { copyFileSync, existsSync } from "node:fs";
import { spawn } from "bun";
import { Client } from "pg";
import * as dotenv from "dotenv";

if (!existsSync(".env") && existsSync(".env.example")) {
  copyFileSync(".env.example", ".env");
}

dotenv.config({ path: "apps/server/.env" });
dotenv.config({ path: ".env" });

const dbUrl = process.env.DATABASE_URL || "postgresql://postgres:password@127.0.0.1:5432/c2i_forum";

async function runCommand(command: string, args: string[], cwd?: string) {
  console.log(`\x1b[34m%s\x1b[0m`, `> ${command} ${args.join(" ")}`);
  const proc = spawn([command, ...args], {
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
    cwd,
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`Command ${command} failed with exit code ${exitCode}`);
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

async function waitForDb() {
  console.log("\x1b[33m%s\x1b[0m", "Waiting for database to be ready...");

  const attempt = async (retries: number): Promise<void> => {
    let client: Client | null = null;
    try {
      client = new Client({
        connectionString: dbUrl,
      });
      await client.connect();
      await client.query("SELECT 1");
      await client.end();
    } catch (e) {
      if (client) {
        try {
          await client.end();
        } catch {}
      }
      if (retries <= 0) {
        console.error("Database connection error:", e);
        throw new Error("Database connection timed out");
      }
      console.log(`Retrying... (${retries} retries left)`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return attempt(retries - 1);
    }
  };

  await attempt(15);
}

async function main() {
  console.log("\x1b[36m%s\x1b[0m", "Starting c2i_forum Database Setup...");

  const composeCmd = await getComposeCommand();
  const engineName = composeCmd.command.includes("podman") ? "Podman" : "Docker";

  console.log("\x1b[33m%s\x1b[0m", `Starting ${engineName} containers...`);
  await runCommand(composeCmd.command, [...composeCmd.args, "up", "postgres", "rustfs", "-d"]);

  await waitForDb();

  console.log("\x1b[33m%s\x1b[0m", "Applying database migrations...");
  await runCommand("bun", ["run", "db:migrate"]);

  console.log("\x1b[33m%s\x1b[0m", "Seeding database...");
  await runCommand("bun", ["run", "db:seed"]);

  console.log(
    "\x1b[32m%s\x1b[0m",
    "\nSetup complete! You can now run 'bun run dev' to start the application.",
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("\x1b[31m%s\x1b[0m", "Setup failed:");
  console.error(err);
  process.exit(1);
});
