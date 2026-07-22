import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";

const rootDir = resolve(import.meta.dirname, "..");
const envPath = resolve(rootDir, ".env");
const envExamplePath = resolve(rootDir, ".env.example");

function generateSecret(length = 32) {
  return randomBytes(length).toString("hex");
}

function ensureEnvFile() {
  console.log("--> [1/4] Setting up environment variables (.env)...");
  if (!existsSync(envPath)) {
    if (existsSync(envExamplePath)) {
      console.log("    Copying .env.example -> .env");
      let content = readFileSync(envExamplePath, "utf8");
      content = content.replace("replace-with-a-local-password", generateSecret(16));
      content = content.replace(
        "replace-with-a-random-secret-at-least-32-characters",
        generateSecret(32),
      );
      content = content.replace("replace-with-a-random-bootstrap-token", generateSecret(32));
      content = content.replace("replace-with-a-rustfs-access-key", generateSecret(16));
      content = content.replace("replace-with-a-rustfs-secret-key", generateSecret(32));
      writeFileSync(envPath, content, "utf8");
    } else {
      console.error("    ERROR: .env.example file not found!");
      process.exit(1);
    }
  } else {
    console.log("    Using existing .env file.");
  }
}

async function runCommand(cmd: string, args: string[]) {
  console.log(`--> Running: ${cmd} ${args.join(" ")}`);
  const proc = Bun.spawn([cmd, ...args], {
    cwd: rootDir,
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`Command '${cmd} ${args.join(" ")}' failed with exit code ${exitCode}`);
  }
}

async function waitForServerReady(maxAttempts = 30) {
  console.log("--> [3/4] Waiting for backend server readiness (http://localhost:3000/readyz)...");
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch("http://localhost:3000/readyz");
      if (res.ok) {
        console.log("    ✓ Backend server is READY!");
        return;
      }
    } catch {
      // Ignored: server still starting up
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
    console.log(`    Attempt ${attempt}/${maxAttempts}: Waiting for backend...`);
  }
  throw new Error("Backend server did not become ready in time.");
}

async function main() {
  console.log("\n=======================================================");
  console.log("       C2I Forum Automated Setup Script (Docker)       ");
  console.log("=======================================================\n");

  ensureEnvFile();

  console.log(
    "\n--> [2/4] Starting Docker Compose stack (PostgreSQL 17, RustFS, Hono Server, Web)...",
  );
  await runCommand("docker", ["compose", "up", "-d", "--build"]);

  await waitForServerReady();

  console.log("\n--> [4/4] Applying database migrations...");
  await runCommand("bun", ["run", "db:migrate"]);

  console.log("\n=======================================================");
  console.log("       ✓ SETUP COMPLETE & SERVICES ARE ONLINE          ");
  console.log("=======================================================");
  console.log("  Web Interface : http://localhost:3001");
  console.log("  API Server    : http://localhost:3000");
  console.log("  Health Check  : http://localhost:3000/readyz");
  console.log("  RustFS S3     : http://localhost:9000");
  console.log("=======================================================\n");
}

main().catch((err) => {
  console.error("\n✖ Setup failed:", err.message);
  process.exit(1);
});
