import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as dotenv from "dotenv";

dotenv.config({ path: "apps/server/.env" });
dotenv.config({ path: ".env" });

const baseUrl = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const metricsToken = process.env.METRICS_AUTH_TOKEN || "";
const stressScriptPath = resolve(process.cwd(), "scripts/stress.js");
const wallpaperPath = "/home/tom/Pictures/Wallpapers/bg.png";

if (!existsSync(stressScriptPath)) {
  console.error(`\x1b[31mError: Stress test script not found at ${stressScriptPath}\x1b[0m`);
  process.exit(1);
}

async function checkLocalK6(): Promise<boolean> {
  return new Promise((res) => {
    const proc = spawn("k6", ["version"], { stdio: "ignore" });
    proc.on("error", () => res(false));
    proc.on("close", (code) => res(code === 0));
  });
}

async function checkDocker(): Promise<boolean> {
  return new Promise((res) => {
    const proc = spawn("docker", ["info"], { stdio: "ignore" });
    proc.on("error", () => res(false));
    proc.on("close", (code) => res(code === 0));
  });
}

async function preAuthenticateUsers(): Promise<string[]> {
  const users = [
    { email: "alice.dupont@student.junia.com", password: "password123" },
    { email: "bob.martin@student.junia.com", password: "password123" },
    { email: "claire.leroy@student.junia.com", password: "password123" },
    { email: "david.moreau@student.junia.com", password: "password123" },
    { email: "emma.petit@student.junia.com", password: "password123" },
    { email: "tech.sarah@junia.com", password: "password123" },
    { email: "tech.lucas@junia.com", password: "password123" },
    { email: "admin@junia.com", password: "password123" },
  ];

  const cookies: string[] = [];

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    try {
      const res = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": `192.168.1.${100 + i}`,
        },
        body: JSON.stringify({ email: u.email, password: u.password }),
      });

      const setCookie = res.headers.get("set-cookie") || "";
      const match = setCookie.match(/better-auth\.session_token=[^;]+/);
      if (match) {
        cookies.push(match[0]);
      }
    } catch {
      // Server may still be offline
    }
  }

  return cookies;
}

async function run() {
  console.log(
    "\x1b[35m[C2I-FORUM] Initializing Comprehensive 1-Minute k6 Load & Stress Test...\x1b[0m",
  );
  console.log(`Target Base URL: \x1b[36m${baseUrl}\x1b[0m`);
  console.log(
    `Upload Wallpaper: \x1b[36m${wallpaperPath}\x1b[0m (exists: ${existsSync(wallpaperPath)})\n`,
  );

  const cookies = await preAuthenticateUsers();
  if (cookies.length > 0) {
    console.log(
      `\x1b[32m✔ Pre-authenticated ${cookies.length} active user sessions for load testing\x1b[0m\n`,
    );
  } else {
    console.log(
      "\x1b[33m⚠ Pre-authentication not available (running in unauthenticated mode)\x1b[0m\n",
    );
  }

  const hasLocalK6 = await checkLocalK6();
  const hasDocker = !hasLocalK6 && (await checkDocker());

  const authEnv = {
    BASE_URL: baseUrl,
    METRICS_AUTH_TOKEN: metricsToken,
    AUTH_COOKIES_JSON: JSON.stringify(cookies),
    IMAGE_PATH: wallpaperPath,
  };

  if (hasLocalK6) {
    console.log("\x1b[32m✔ Using local k6 binary\x1b[0m\n");
    const k6 = spawn("k6", ["run", stressScriptPath], {
      stdio: "inherit",
      env: {
        ...process.env,
        ...authEnv,
      },
    });

    k6.on("close", (code) => process.exit(code ?? 0));
  } else if (hasDocker) {
    console.log("\x1b[32m✔ Using grafana/k6 Docker container (host networking)\x1b[0m\n");
    const scriptContent = readFileSync(stressScriptPath, "utf-8");

    const dockerArgs = [
      "run",
      "--rm",
      "-i",
      "--network=host",
      "-v",
      `${wallpaperPath}:${wallpaperPath}:ro`,
      "-e",
      `BASE_URL=${baseUrl}`,
      "-e",
      `METRICS_AUTH_TOKEN=${metricsToken}`,
      "-e",
      `AUTH_COOKIES_JSON=${authEnv.AUTH_COOKIES_JSON}`,
      "-e",
      `IMAGE_PATH=${wallpaperPath}`,
      "grafana/k6",
      "run",
      "-",
    ];

    const k6 = spawn("docker", dockerArgs, {
      stdio: ["pipe", "inherit", "inherit"],
    });

    k6.stdin.write(scriptContent);
    k6.stdin.end();

    k6.on("close", (code) => process.exit(code ?? 0));
  } else {
    console.error(
      "\x1b[31mError: Neither local `k6` CLI nor `docker` is available to execute the load test.\x1b[0m",
    );
    console.error(
      "Please install k6 (https://k6.io/docs/get-started/installation/) or start Docker.",
    );
    process.exit(1);
  }
}

void run();
