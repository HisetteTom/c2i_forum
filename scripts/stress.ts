import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as dotenv from "dotenv";

dotenv.config({ path: "apps/server/.env" });
dotenv.config({ path: ".env" });

process.env.DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://postgres:password@127.0.0.1:5433/c2i_forum";

const metricsToken = process.env.METRICS_AUTH_TOKEN || "";
const stressScriptPath = resolve(process.cwd(), "scripts/stress.js");
const fixturesDir = resolve(process.cwd(), "scripts/fixtures");
const smallImagePath = join(fixturesDir, "stress-test-small.png");
const mediumImagePath = join(fixturesDir, "stress-test-medium.png");

if (!existsSync(stressScriptPath)) {
  console.error(`\x1b[31mError: Stress test script not found at ${stressScriptPath}\x1b[0m`);
  process.exit(1);
}

async function discoverLiveServerUrl(): Promise<string> {
  const candidateUrls = [
    process.env.BASE_URL,
    process.env.BETTER_AUTH_URL,
    process.env.VITE_SERVER_URL,
    "https://api.c2i-forum.localhost",
    "http://127.0.0.1:3000",
    "http://localhost:3000",
  ].filter((u): u is string => Boolean(u && u.trim()));

  const uniqueCandidates = [...new Set(candidateUrls)];
  console.log("\x1b[35m[Probe] Discovering active forum server instance...\x1b[0m");

  for (const url of uniqueCandidates) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1500);

      const res = await fetch(`${url}/healthz`, {
        signal: controller.signal,
        // @ts-expect-error - Bun/Node tls option
        tls: { rejectUnauthorized: false },
      }).catch(() => null);

      clearTimeout(timeoutId);

      if (res && (res.status === 200 || res.ok)) {
        console.log(`\x1b[32m✔ Active server detected at: ${url}\x1b[0m\n`);
        return url;
      }
    } catch {
      // Candidate not reachable
    }
  }

  const fallbackUrl = process.env.BETTER_AUTH_URL || "http://localhost:3000";
  console.log(
    `\x1b[33m⚠ No responding /healthz probe found on candidates (${uniqueCandidates.join(", ")}). Falling back to ${fallbackUrl}\x1b[0m\n`,
  );
  return fallbackUrl;
}

async function ensureImageFixtures(): Promise<void> {
  if (!existsSync(fixturesDir)) {
    mkdirSync(fixturesDir, { recursive: true });
  }

  // Create valid 200x150 small PNG fixture if missing
  if (!existsSync(smallImagePath)) {
    try {
      // @ts-expect-error dynamic import of sharp from server workspace
      const sharp = (await import("../apps/server/node_modules/sharp")).default;
      const smallBuf = await sharp({
        create: {
          width: 200,
          height: 150,
          channels: 4,
          background: { r: 245, g: 169, b: 127, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      writeFileSync(smallImagePath, smallBuf);
    } catch {
      // Fallback base64-encoded 1x1 valid PNG
      const rawPng = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      );
      writeFileSync(smallImagePath, rawPng);
    }
  }

  // Create valid 1200x800 medium PNG fixture if missing
  if (!existsSync(mediumImagePath)) {
    try {
      // @ts-expect-error dynamic import of sharp from server workspace
      const sharp = (await import("../apps/server/node_modules/sharp")).default;
      const medBuf = await sharp({
        create: {
          width: 800,
          height: 600,
          channels: 4,
          background: { r: 138, g: 173, b: 244, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      writeFileSync(mediumImagePath, medBuf);
    } catch {
      const rawPng = readFileSync(smallImagePath);
      writeFileSync(mediumImagePath, rawPng);
    }
  }
}

async function provision100UserSessions(baseUrl: string): Promise<string[]> {
  console.log("\x1b[35m[Auth] Provisioning 100 pre-authenticated user sessions...\x1b[0m");

  const { db } = await import("../packages/db/src/index");
  const { user } = await import("../packages/db/src/schema/auth");
  const { category } = await import("../packages/db/src/schema/category");
  const { like, eq } = await import("drizzle-orm");

  // Clean previous stress test users
  try {
    await db.delete(user).where(like(user.email, "stress%"));
  } catch {}

  // Ensure default categories exist
  try {
    await db
      .insert(category)
      .values([
        {
          name: "Wi-Fi & Network",
          slug: "wifi",
          description: "Campus Wi-Fi connectivity and network infrastructure issues",
          icon: "wifi-high",
        },
        {
          name: "Software & Applications",
          slug: "software",
          description: "Development tools, IDEs, software licenses, and OS support",
          icon: "cpu",
        },
        {
          name: "Hardware & Equipment",
          slug: "hardware",
          description: "Lab computers, printers, monitors, and physical peripherals",
          icon: "desktop",
        },
        {
          name: "User Accounts & Access",
          slug: "accounts",
          description: "JUNIA account access, credentials, and permissions",
          icon: "key",
        },
      ])
      .onConflictDoNothing();
  } catch {}

  const userAccounts = [
    { email: "admin@junia.com", name: "System Admin", role: "ADMIN" as const },
    { email: "tech.sarah@junia.com", name: "Sarah Tech", role: "TECHNICIAN" as const },
    { email: "tech.marcus@junia.com", name: "Marcus Tech", role: "TECHNICIAN" as const },
    { email: "alice.dupont@student.junia.com", name: "Alice Dupont", role: "STUDENT" as const },
    { email: "bob.martin@student.junia.com", name: "Bob Martin", role: "STUDENT" as const },
  ];

  for (let i = 1; i <= 85; i++) {
    userAccounts.push({
      email: `stress.student.${i}@student.junia.com`,
      name: `Student User ${i}`,
      role: "STUDENT" as const,
    });
  }

  for (let i = 1; i <= 8; i++) {
    userAccounts.push({
      email: `stress.tech.${i}@junia.com`,
      name: `Technician ${i}`,
      role: "TECHNICIAN" as const,
    });
  }

  for (let i = 1; i <= 2; i++) {
    userAccounts.push({
      email: `stress.admin.${i}@junia.com`,
      name: `Admin Manager ${i}`,
      role: "ADMIN" as const,
    });
  }

  const BATCH_SIZE = 10;
  const cookies: string[] = [];

  for (let b = 0; b < userAccounts.length; b += BATCH_SIZE) {
    const batch = userAccounts.slice(b, b + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (acc, idx) => {
        const globalIdx = b + idx;
        const ip = `10.200.${Math.floor(globalIdx / 250)}.${(globalIdx % 250) + 1}`;
        try {
          // Attempt sign-up first
          let res = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
            body: JSON.stringify({ email: acc.email, password: "password123", name: acc.name }),
            // @ts-expect-error Bun/Node tls option
            tls: { rejectUnauthorized: false },
          });

          if (res.status !== 200) {
            // User might exist, sign in
            res = await fetch(`${baseUrl}/api/auth/sign-in/email`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
              body: JSON.stringify({ email: acc.email, password: "password123" }),
              // @ts-expect-error Bun/Node tls option
              tls: { rejectUnauthorized: false },
            });
          }

          if (res.status === 200) {
            if (acc.role !== "STUDENT") {
              await db
                .update(user)
                .set({ role: acc.role, emailVerified: true })
                .where(eq(user.email, acc.email))
                .catch(() => undefined);
            }

            const setCookie = res.headers.get("set-cookie") || "";
            return setCookie
              .split(",")
              .map((c) => c.split(";")[0].trim())
              .filter(Boolean)
              .join("; ");
          }
        } catch (err) {
          console.error(`Failed to authenticate ${acc.email}:`, err);
        }
        return "";
      }),
    );

    for (const c of batchResults) {
      if (c) cookies.push(c);
    }
  }

  console.log(
    `\x1b[32m✔ Successfully signed and verified ${cookies.length} active sessions\x1b[0m\n`,
  );
  return cookies;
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

async function run() {
  console.log(
    "\x1b[36m========================================================================\x1b[0m",
  );
  console.log("\x1b[1m\x1b[35m  [C2I-FORUM] 5-Minute 100-User Heavy k6 Load & Stress Suite\x1b[0m");
  console.log(
    "\x1b[36m========================================================================\x1b[0m\n",
  );

  const baseUrl = await discoverLiveServerUrl();
  await ensureImageFixtures();

  console.log(`Target Base URL:       \x1b[36m${baseUrl}\x1b[0m`);
  console.log(`Small Image Fixture:   \x1b[36m${smallImagePath}\x1b[0m`);
  console.log(`Medium Image Fixture:  \x1b[36m${mediumImagePath}\x1b[0m\n`);

  const cookies = await provision100UserSessions(baseUrl);
  const hasLocalK6 = await checkLocalK6();
  const hasDocker = !hasLocalK6 && (await checkDocker());

  const authEnv = {
    BASE_URL: baseUrl,
    METRICS_AUTH_TOKEN: metricsToken,
    AUTH_COOKIES_JSON: JSON.stringify(cookies),
    IMAGE_PATH_SMALL: smallImagePath,
    IMAGE_PATH_MEDIUM: mediumImagePath,
  };

  if (hasLocalK6) {
    console.log("\x1b[32m✔ Executing load test via local k6 CLI\x1b[0m\n");
    const k6 = spawn("k6", ["run", "--insecure-skip-tls-verify", stressScriptPath], {
      stdio: "inherit",
      env: {
        ...process.env,
        ...authEnv,
      },
    });

    k6.on("close", (code) => process.exit(code ?? 0));
  } else if (hasDocker) {
    console.log(
      "\x1b[32m✔ Executing load test via grafana/k6 Docker container (host networking)\x1b[0m\n",
    );
    const scriptContent = readFileSync(stressScriptPath, "utf-8");

    const dockerArgs = [
      "run",
      "--rm",
      "-i",
      "--network=host",
      "-v",
      `${fixturesDir}:${fixturesDir}:ro`,
      "-e",
      `BASE_URL=${baseUrl}`,
      "-e",
      `METRICS_AUTH_TOKEN=${metricsToken}`,
      "-e",
      `AUTH_COOKIES_JSON=${authEnv.AUTH_COOKIES_JSON}`,
      "-e",
      `IMAGE_PATH_SMALL=${smallImagePath}`,
      "-e",
      `IMAGE_PATH_MEDIUM=${mediumImagePath}`,
      "grafana/k6",
      "run",
      "--insecure-skip-tls-verify",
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
