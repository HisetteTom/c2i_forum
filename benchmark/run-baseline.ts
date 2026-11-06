// Baseline/after benchmark runner: builds web preview, starts isolated API,
// runs k6 load + browser vitals, saves output under benchmark/out/<label>/.
import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as dotenv from "dotenv";

dotenv.config({ path: "apps/server/.env" });
dotenv.config({ path: ".env" });

// Credentials come from the environment (scripts/seed.ts prints them). Never
// hard-code a real account password in the repo.
function adminEmail() {
  return process.env.SEED_ADMIN_EMAIL ?? "tom.hisette@student.junia.com";
}
function adminPassword() {
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) throw new Error("Set SEED_ADMIN_PASSWORD (the password used by scripts/seed.ts)");
  return password;
}

const label = process.argv[2] ?? "run";
const outDir = resolve("benchmark", "out", label);
mkdirSync(outDir, { recursive: true });

const apiPort = 3004;
const previewPort = 4173;
const apiOrigin = `http://localhost:${apiPort}`;
const previewOrigin = `http://localhost:${previewPort}`;

const children: (() => void)[] = [];
const cleanup = () => {
  for (const kill of children) kill();
};
process.on("exit", cleanup);
process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});

async function waitForUrl(url: string, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server may still be starting up.
    }
    await Bun.sleep(100);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function runCapture(command: string[], outFile: string, env = process.env): Promise<number> {
  return new Promise((resolveExit) => {
    const child = spawn(command[0]!, command.slice(1), { stdio: ["inherit", "pipe", "pipe"], env });
    let output = "";
    child.stdout?.on("data", (d: string) => {
      output += d;
      process.stdout.write(d);
    });
    child.stderr?.on("data", (d: string) => {
      output += d;
      process.stderr.write(d);
    });
    child.on("exit", (code) => {
      writeFileSync(join(outDir, outFile), output);
      resolveExit(code ?? 1);
    });
  });
}

console.log("Building web preview bundle...");
await runCapture(["bun", "run", "build"], "web-build.log");

console.log(`Starting isolated API at ${apiOrigin}...`);
const serverEnvironment = { ...process.env };
for (const key of [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "RUSTFS_ENDPOINT",
  "RUSTFS_ACCESS_KEY",
  "RUSTFS_SECRET_KEY",
  "RUSTFS_BUCKET",
]) {
  delete serverEnvironment[key];
}
const api = Bun.spawn(["bun", "--env-file=.env", "run", "src/index.ts"], {
  cwd: resolve("apps/server"),
  env: {
    ...serverEnvironment,
    PORT: String(apiPort),
    CORS_ORIGIN: previewOrigin,
    BETTER_AUTH_URL: apiOrigin,
  },
  stdout: "ignore",
  stderr: "ignore",
});
children.push(() => api.kill());
await waitForUrl(`${apiOrigin}/readyz`);

console.log(`Starting preview at ${previewOrigin}...`);
const preview = Bun.spawn(
  [
    "bun",
    "run",
    "serve",
    "--host",
    "localhost",
    "--port",
    String(previewPort),
    "--strictPort",
    "--outDir",
    "dist",
    "--logLevel",
    "error",
  ],
  { cwd: resolve("apps/web"), env: process.env, stdout: "ignore", stderr: "ignore" },
);
children.push(() => preview.kill());
await waitForUrl(previewOrigin);

// Sign in as seeded admin to get a session cookie for the load test.
console.log("Signing in to obtain session cookie...");
const signIn = await fetch(`${apiOrigin}/api/auth/sign-in/email`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: adminEmail(), password: adminPassword() }),
});
if (!signIn.ok) throw new Error(`Sign-in failed: ${signIn.status}`);
const setCookie = signIn.headers.getSetCookie?.() ?? [];
const authCookie = setCookie
  .map((cookieLine) => cookieLine.split(";")[0] ?? "")
  .find((cookieLine) => cookieLine.startsWith("better-auth.session_token="));
if (!authCookie) throw new Error("No session cookie returned");

const playwrightChromium = resolve(".cache", "ms-playwright");
const chromiumPath = readdirSync(playwrightChromium, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name.startsWith("chromium-"))
  .map((entry) => join(playwrightChromium, entry.name, "chrome-linux64", "chrome"))
  .sort()
  .at(-1);
if (!chromiumPath) throw new Error("No Playwright chromium found; run: bun run test:e2e:install");
const k6Environment = {
  ...process.env,
  K6_BROWSER_EXECUTABLE_PATH: chromiumPath,
  K6_NO_USAGE_REPORT: "true",
};

console.log("\n=== k6 load test (API) ===");
const loadExit = await runCapture(
  [
    "k6",
    "run",
    "-e",
    `TARGET_URL=${apiOrigin}`,
    "-e",
    `AUTH_COOKIE=${authCookie}`,
    "tests/k6/load-test.js",
  ],
  "k6-load.log",
  k6Environment,
);

console.log("\n=== k6 browser vitals (preview) ===");
const vitalsExit = await runCapture(
  ["k6", "run", "-e", `APP_URL=${previewOrigin}`, "tests/k6/browser-vitals.js"],
  "k6-vitals.log",
  k6Environment,
);

writeFileSync(
  join(outDir, "summary.json"),
  JSON.stringify({ label, timestamp: new Date().toISOString(), loadExit, vitalsExit }, null, 2),
);

console.log(`\nDone. Results in ${outDir}`);
cleanup();
process.exit(loadExit === 0 && vitalsExit === 0 ? 0 : 1);
