import { constants } from "node:fs";
import { access, mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import type { BrowserContext } from "@playwright/test";

const projectRoot = resolve(import.meta.dir, "..");
const reportDirectory = join(projectRoot, "reports", "lighthouse");
const webDirectory = join(projectRoot, "apps", "web");
const serverDirectory = join(projectRoot, "apps", "server");
const defaultTarget = "/login";
const previewPort = Number(process.env.LIGHTHOUSE_PREVIEW_PORT ?? "4173");
const apiPort = Number(process.env.LIGHTHOUSE_API_PORT ?? "3004");
const runCount = Number(process.env.LIGHTHOUSE_RUNS ?? "3");
const minimumPerformanceScore = Number(process.env.LIGHTHOUSE_MIN_SCORE ?? "90");
const authCookieFile = process.env.LIGHTHOUSE_AUTH_COOKIE_FILE;

type AuditResult = {
  run: number;
  performance: number;
  fcpMs: number;
  lcpMs: number;
  tbtMs: number;
  cls: number;
  htmlReport: string;
  jsonReport: string;
};

function reportTimestamp() {
  return new Date()
    .toISOString()
    .replaceAll(":", "-")
    .replace(/\.\d{3}Z$/, "Z");
}

function reportLabel(pathname: string) {
  const pathLabel = pathname
    .split("/")
    .filter(Boolean)
    .join("-")
    .replaceAll(/[^a-zA-Z0-9_-]/g, "-");

  return pathLabel || "home";
}

async function isExecutable(path: string) {
  try {
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function findPlaywrightChromium() {
  const cacheDirectory = join(projectRoot, ".cache", "ms-playwright");

  try {
    const entries = await readdir(cacheDirectory, { withFileTypes: true });
    const chromiumDirectories = entries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith("chromium-"))
      .map((entry) => entry.name)
      .sort()
      .reverse();

    for (const directory of chromiumDirectories) {
      const candidates = [
        join(cacheDirectory, directory, "chrome-linux64", "chrome"),
        join(cacheDirectory, directory, "chrome-linux", "chrome"),
        join(cacheDirectory, directory, "chrome-win", "chrome.exe"),
        join(
          cacheDirectory,
          directory,
          "chrome-mac",
          "Chromium.app",
          "Contents",
          "MacOS",
          "Chromium",
        ),
      ];

      for (const candidate of candidates) {
        if (await isExecutable(candidate)) return candidate;
      }
    }
  } catch {
    // Lighthouse will fall back to its normal system Chrome discovery.
  }
}

async function waitForUrl(url: string, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
    } catch {
      // The process may still be starting.
    }

    await Bun.sleep(100);
  }

  throw new Error(`Timed out waiting for ${url}`);
}

async function run(command: string[], cwd: string, env = process.env) {
  const child = Bun.spawn(command, {
    cwd,
    env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  const exitCode = await child.exited;
  if (exitCode !== 0) {
    throw new Error(`Command failed (${exitCode}): ${command.join(" ")}`);
  }
}

function readMetric(report: LighthouseReport, auditId: string) {
  return report.audits[auditId]?.numericValue ?? 0;
}

type LighthouseReport = {
  categories: { performance: { score: number | null } };
  audits: Record<string, { numericValue?: number }>;
  finalDisplayedUrl: string;
};

const requestedTarget = process.argv[2] ?? process.env.LIGHTHOUSE_URL ?? defaultTarget;
const authCookie = (
  authCookieFile
    ? await readFile(resolve(authCookieFile), "utf8")
    : process.env.LIGHTHOUSE_AUTH_COOKIE
)?.trim();
let target: URL;

try {
  target = new URL(requestedTarget, "http://localhost");
} catch {
  console.error(`Invalid Lighthouse target: ${requestedTarget}`);
  process.exit(1);
}

if (!Number.isInteger(runCount) || runCount < 1 || runCount > 5) {
  console.error("LIGHTHOUSE_RUNS must be an integer between 1 and 5.");
  process.exit(1);
}
if (
  !Number.isInteger(minimumPerformanceScore) ||
  minimumPerformanceScore < 0 ||
  minimumPerformanceScore > 100
) {
  console.error("LIGHTHOUSE_MIN_SCORE must be an integer between 0 and 100.");
  process.exit(1);
}

await mkdir(reportDirectory, { recursive: true });

const chromiumPath = process.env.CHROME_PATH ?? (await findPlaywrightChromium());
const previewOrigin = `http://localhost:${previewPort}`;
const apiOrigin = `http://localhost:${apiPort}`;
const auditUrl = new URL(`${target.pathname}${target.search}`, previewOrigin);
const timestamp = reportTimestamp();
const label = reportLabel(target.pathname);
const temporaryDirectory = await mkdtemp(join(tmpdir(), "c2i-lighthouse-"));
const buildDirectory = join(temporaryDirectory, "web");
const childProcesses: Bun.Subprocess[] = [];
const results: AuditResult[] = [];

function stopChildren() {
  for (const child of childProcesses.reverse()) {
    if (!child.killed) child.kill();
  }
}

process.once("SIGINT", () => {
  stopChildren();
  process.exit(130);
});
process.once("SIGTERM", () => {
  stopChildren();
  process.exit(143);
});

try {
  console.log("Building an isolated production web bundle...");
  await run(
    ["bun", "run", "build", "--outDir", buildDirectory, "--emptyOutDir", "--logLevel", "error"],
    webDirectory,
    {
      ...process.env,
      VITE_SERVER_URL: apiOrigin,
    },
  );

  console.log(`Starting an isolated API at ${apiOrigin}...`);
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
    cwd: serverDirectory,
    env: {
      ...serverEnvironment,
      PORT: String(apiPort),
      CORS_ORIGIN: previewOrigin,
      BETTER_AUTH_URL: apiOrigin,
      NODE_ENV: process.env.LIGHTHOUSE_API_NODE_ENV ?? "development",
    },
    stdout: "ignore",
    stderr: "ignore",
  });
  childProcesses.push(api);
  await waitForUrl(`${apiOrigin}/readyz`);

  console.log(`Starting the production preview at ${previewOrigin}...`);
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
      buildDirectory,
      "--logLevel",
      "error",
    ],
    {
      cwd: webDirectory,
      env: process.env,
      stdout: "ignore",
      stderr: "ignore",
    },
  );
  childProcesses.push(preview);
  await waitForUrl(auditUrl.toString());

  const lighthouseEnvironment = { ...process.env };
  if (chromiumPath) {
    lighthouseEnvironment.CHROME_PATH = chromiumPath;
    console.log(`Using Chromium: ${basename(chromiumPath)}`);
  }
  if (authCookie) {
    console.log("Using authenticated request headers.");
  }

  for (let runNumber = 1; runNumber <= runCount; runNumber++) {
    const reportBase = join(reportDirectory, `${timestamp}-${label}-run-${runNumber}`);
    let authenticatedContext: BrowserContext | undefined;
    const lighthouseArguments = [
      "bunx",
      "--bun",
      "lighthouse",
      auditUrl.toString(),
      "--output=html",
      "--output=json",
      `--output-path=${reportBase}`,
      "--quiet",
      "--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage",
    ];
    if (authCookie) {
      const separatorIndex = authCookie.indexOf("=");
      if (separatorIndex < 1) {
        throw new Error("The Lighthouse authentication cookie is invalid.");
      }

      const remoteDebuggingPort = 9222 + runNumber;
      const { chromium } = await import("@playwright/test");
      authenticatedContext = await chromium.launchPersistentContext(
        join(temporaryDirectory, `chrome-profile-${runNumber}`),
        {
          executablePath: chromiumPath,
          headless: true,
          args: [
            `--remote-debugging-port=${remoteDebuggingPort}`,
            "--no-sandbox",
            "--disable-dev-shm-usage",
          ],
        },
      );
      const cookieName = authCookie.slice(0, separatorIndex);
      await authenticatedContext.addCookies([
        {
          name: cookieName,
          value: authCookie.slice(separatorIndex + 1),
          url: apiOrigin,
          httpOnly: true,
          secure: cookieName.startsWith("__Secure-"),
          sameSite: cookieName.startsWith("__Secure-") ? "None" : "Lax",
        },
      ]);
      const sessionCheckPage = await authenticatedContext.newPage();
      const sessionUrl = `${apiOrigin}/api/auth/get-session`;
      const sessionRequestPromise = sessionCheckPage.waitForRequest(sessionUrl);
      const sessionCheckResponse = await sessionCheckPage.goto(sessionUrl);
      const sessionRequest = await sessionRequestPromise;
      const sessionRequestHeaders = await sessionRequest.allHeaders();
      // SAFETY: get-session endpoint returns JSON payload with user object if authenticated.
      const sessionCheck = (await sessionCheckResponse?.json()) as { user?: unknown } | undefined;
      const storedCookies = await authenticatedContext.cookies(apiOrigin);
      await sessionCheckPage.close();
      if (!sessionCheck?.user) {
        throw new Error(
          `The Lighthouse authentication cookie did not produce a valid session (HTTP ${sessionCheckResponse?.status() ?? "unknown"}; stored cookies: ${storedCookies.map((cookie) => cookie.name).join(", ") || "none"}; cookie header sent: ${Boolean(sessionRequestHeaders.cookie)}; exact value: ${sessionRequestHeaders.cookie === authCookie}).`,
        );
      }
      await waitForUrl(`http://localhost:${remoteDebuggingPort}/json/version`);
      lighthouseArguments.push(
        `--port=${remoteDebuggingPort}`,
        "--disable-storage-reset",
        `--extra-headers=${JSON.stringify({ Cookie: authCookie })}`,
      );
    }

    console.log(`Auditing ${auditUrl} (${runNumber}/${runCount})...`);
    try {
      await run(lighthouseArguments, projectRoot, lighthouseEnvironment);
    } finally {
      await authenticatedContext?.close();
    }

    const htmlReport = `${reportBase}.report.html`;
    const jsonReport = `${reportBase}.report.json`;
    // SAFETY: Lighthouse CLI outputs a JSON report conforming to the LighthouseReport interface.
    const report = JSON.parse(await readFile(jsonReport, "utf8")) as LighthouseReport;
    if (new URL(report.finalDisplayedUrl).pathname !== target.pathname) {
      throw new Error(
        `Lighthouse was redirected to ${report.finalDisplayedUrl}; expected to audit ${target.pathname}.`,
      );
    }
    results.push({
      run: runNumber,
      performance: Math.round((report.categories.performance.score ?? 0) * 100),
      fcpMs: readMetric(report, "first-contentful-paint"),
      lcpMs: readMetric(report, "largest-contentful-paint"),
      tbtMs: readMetric(report, "total-blocking-time"),
      cls: readMetric(report, "cumulative-layout-shift"),
      htmlReport,
      jsonReport,
    });
  }
} finally {
  stopChildren();
  await rm(temporaryDirectory, { recursive: true, force: true });
}

const median = [...results].sort((a, b) => a.performance - b.performance)[
  Math.floor(results.length / 2)
];

console.log("\nLighthouse production results:");
for (const result of results) {
  console.log(
    `Run ${result.run}: ${result.performance} performance, FCP ${(result.fcpMs / 1_000).toFixed(1)}s, LCP ${(result.lcpMs / 1_000).toFixed(1)}s, TBT ${Math.round(result.tbtMs)}ms, CLS ${result.cls}`,
  );
  console.log(`  HTML: ${relative(projectRoot, result.htmlReport)}`);
  console.log(`  JSON: ${relative(projectRoot, result.jsonReport)}`);
}
console.log(`Median performance score: ${median.performance}`);

if (median.performance < minimumPerformanceScore) {
  console.error(
    `Performance regression: expected at least ${minimumPerformanceScore}, received ${median.performance}.`,
  );
  process.exitCode = 1;
}
