import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import * as dotenv from "dotenv";
import {
  auditMultipleTargets,
  findPlaywrightChromium,
  reportTimestamp,
  type TargetAuditSummary,
} from "../scripts/lighthouse";

// Load environment configuration
dotenv.config({ path: "apps/server/.env" });
dotenv.config({ path: ".env" });

// CLI Arguments
const args = process.argv.slice(2);
const isQuick = args.includes("--quick");
const isStress = args.includes("--stress");
const onlyFlag = args
  .find((a) => a.startsWith("--only="))
  ?.split("=")[1]
  ?.toLowerCase();
const labelArg = args.find((a) => !a.startsWith("--")) ?? (isQuick ? "quick" : "run");

const outDir = resolve("benchmark", "out", labelArg);
mkdirSync(outDir, { recursive: true });

const apiPort = Number(process.env.LIGHTHOUSE_API_PORT ?? "3004");
const previewPort = Number(process.env.LIGHTHOUSE_PREVIEW_PORT ?? "4173");
const apiOrigin = `http://localhost:${apiPort}`;
const previewOrigin = `http://localhost:${previewPort}`;

const children: (() => void)[] = [];
const cleanup = () => {
  for (const kill of children) {
    try {
      kill();
    } catch {}
  }
};
process.on("exit", cleanup);
process.on("SIGINT", () => {
  cleanup();
  process.exit(130);
});
process.on("SIGTERM", () => {
  cleanup();
  process.exit(143);
});

async function waitForUrl(url: string, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
    } catch {}
    await Bun.sleep(100);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function runCapture(
  command: string[],
  outFile: string,
  env = process.env,
): Promise<{ code: number; output: string }> {
  return new Promise((resolvePromise) => {
    const child = spawn(command[0]!, command.slice(1), {
      stdio: ["inherit", "pipe", "pipe"],
      env,
    });
    let output = "";
    child.stdout?.on("data", (chunk: Buffer | string) => {
      const str = chunk.toString();
      output += str;
      process.stdout.write(str);
    });
    child.stderr?.on("data", (chunk: Buffer | string) => {
      const str = chunk.toString();
      output += str;
      process.stderr.write(str);
    });
    child.on("close", (code) => {
      writeFileSync(join(outDir, outFile), output);
      resolvePromise({ code: code ?? 1, output });
    });
  });
}

function parseDurationMs(val: string): number | null {
  if (!val || val === "N/A") return null;
  if (val.endsWith("ms")) return parseFloat(val.slice(0, -2));
  if (val.endsWith("s")) return parseFloat(val.slice(0, -1)) * 1000;
  if (val.endsWith("µs") || val.endsWith("us")) return parseFloat(val.slice(0, -2)) / 1000;
  const num = parseFloat(val);
  return Number.isNaN(num) ? null : num;
}

function parseEndpointP95(log: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(
    `(?:{\\s*name:${escaped}\\s*}|name:${escaped})[^\\n]*p\\(95\\)=([^\\s]+)`,
  );
  const match = log.match(regex);
  return match ? match[1] : "N/A";
}

function parseK6Metrics(log: string) {
  const p95Match = log.match(
    /http_req_duration\.*:\s+avg=([^\s]+)\s+min=([^\s]+)\s+med=([^\s]+)\s+max=([^\s]+)\s+p\(90\)=([^\s]+)\s+p\(95\)=([^\s]+)/,
  );
  const failedMatch = log.match(/http_req_failed\.*:\s+([\d.]+%)/);
  const checksModern = log.match(/checks_succeeded\.*:\s+([\d.]+%)\s+(\d+)\s+out of\s+(\d+)/);
  const checksLegacy = log.match(/checks\.*:\s+([\d.]*%).*✓\s+(\d+)\s+✗\s+(\d+)/);

  const fcpMatch = log.match(/browser_web_vital_fcp\.*:[^\n]*p\(95\)=([^\s]+)/);
  const lcpMatch = log.match(/browser_web_vital_lcp\.*:[^\n]*p\(95\)=([^\s]+)/);
  const inpMatch = log.match(/browser_web_vital_inp\.*:[^\n]*p\(95\)=([^\s]+)/);

  return {
    p95: p95Match ? p95Match[6] : "N/A",
    avg: p95Match ? p95Match[1] : "N/A",
    failedRate: failedMatch ? failedMatch[1] : "N/A",
    checksPercent: checksModern ? checksModern[1] : checksLegacy ? checksLegacy[1] : "N/A",
    checksPassed: checksModern ? checksModern[2] : checksLegacy ? checksLegacy[2] : "N/A",
    checksFailed: checksLegacy ? checksLegacy[3] : "0",
    fcpP95: fcpMatch ? fcpMatch[1] : "N/A",
    lcpP95: lcpMatch ? lcpMatch[1] : "N/A",
    inpP95: inpMatch ? inpMatch[1] : "N/A",
    feedP95: parseEndpointP95(log, "GET /api/tickets feed"),
    searchP95: parseEndpointP95(log, "GET /api/tickets search"),
    ticketCreateP95: parseEndpointP95(log, "POST /api/tickets"),
    commentCreateP95: parseEndpointP95(log, "POST /api/tickets/:id/comments"),
  };
}

async function main() {
  // Prevent synthetic benchmark runs from loading or reporting to Sentry
  delete process.env.VITE_SENTRY_DSN;

  console.log("\x1b[38;2;245;169;127m" + "=".repeat(78) + "\x1b[0m");
  console.log(
    "\x1b[1m\x1b[38;2;138;173;244m  [C2I-FORUM] Unified All-in-One Benchmark & Performance Suite\x1b[0m",
  );
  console.log(
    `  Label: \x1b[38;2;245;169;127m${labelArg}\x1b[0m | Mode: \x1b[38;2;166;218;149m${isQuick ? "QUICK" : isStress ? "STRESS" : "STANDARD"}\x1b[0m | Scope: \x1b[38;2;198;160;246m${onlyFlag ?? "ALL"}\x1b[0m`,
  );
  console.log("\x1b[38;2;245;169;127m" + "=".repeat(78) + "\x1b[0m\n");

  const runLighthouse = !onlyFlag || onlyFlag === "lighthouse";
  const runApi = !onlyFlag || onlyFlag === "api";
  const runBrowser = !onlyFlag || onlyFlag === "browser";

  // Step 1: Build production preview bundle
  console.log("\x1b[36m[1/6] Building production web preview bundle...\x1b[0m");
  const buildResult = await runCapture(["bun", "run", "build"], "web-build.log");
  if (buildResult.code !== 0) {
    console.error("\x1b[31mProduction web build failed!\x1b[0m");
    process.exit(1);
  }

  // Step 2: Start isolated API server
  console.log(`\x1b[36m[2/6] Starting isolated API server on ${apiOrigin}...\x1b[0m`);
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

  // Step 3: Start production preview server
  console.log(`\x1b[36m[3/6] Starting web preview on ${previewOrigin}...\x1b[0m`);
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
    {
      cwd: resolve("apps/web"),
      env: { ...process.env, VITE_SERVER_URL: apiOrigin },
      stdout: "ignore",
      stderr: "ignore",
    },
  );
  children.push(() => preview.kill());
  await waitForUrl(previewOrigin);

  // Step 4: Obtain session cookie & discover sample ticket ID
  console.log("\x1b[36m[4/6] Authenticating and probing initial dataset...\x1b[0m");
  const signIn = await fetch(`${apiOrigin}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "tom.hisette@student.junia.com", password: "p4shryfH" }),
  });
  if (!signIn.ok) throw new Error(`Sign-in failed with status ${signIn.status}`);
  const setCookie = signIn.headers.getSetCookie?.() ?? [];
  const authCookie = setCookie
    .map((c) => (c.split(";")[0] ?? "").trim())
    .filter((c) => c.includes("better-auth."))
    .join("; ");
  if (!authCookie) throw new Error("No better-auth session cookie returned");

  let sampleTicketId = "";
  try {
    const ticketsRes = await fetch(`${apiOrigin}/api/tickets?page=1&limit=1`, {
      headers: { Cookie: authCookie },
    });
    if (ticketsRes.ok) {
      // SAFETY: GET /api/tickets endpoint returns an object with tickets list.
      const ticketsData = (await ticketsRes.json()) as { tickets?: { id: string }[] };
      sampleTicketId = ticketsData.tickets?.[0]?.id ?? "";
    }
  } catch {}

  const chromiumPath = (await findPlaywrightChromium()) ?? process.env.CHROME_PATH;
  if (!chromiumPath) {
    throw new Error("No Playwright Chromium binary found. Run: bun run test:e2e:install");
  }

  const k6Environment = {
    ...process.env,
    TARGET_URL: apiOrigin,
    APP_URL: previewOrigin,
    AUTH_COOKIE: authCookie,
    TICKET_ID: sampleTicketId,
    TEST_MODE: isQuick ? "quick" : isStress ? "stress" : "standard",
    K6_BROWSER_EXECUTABLE_PATH: chromiumPath,
    K6_NO_USAGE_REPORT: "true",
  };

  // Step 5: Multi-Page Lighthouse
  let lighthouseSummaries: TargetAuditSummary[] = [];
  if (runLighthouse) {
    console.log(
      "\n\x1b[1m\x1b[38;2;138;173;244m=== Phase A: Multi-Page Lighthouse Audits ===\x1b[0m",
    );
    const targets = ["/", "/login", "/dashboard"];
    if (sampleTicketId) {
      targets.push(`/dashboard?ticketId=${sampleTicketId}`);
    }
    lighthouseSummaries = await auditMultipleTargets({
      targets,
      previewOrigin,
      apiOrigin,
      authCookie,
      chromiumPath,
      runCount: isQuick ? 1 : 2,
      timestamp: reportTimestamp(),
    });
  }

  // Step 6: k6 API Load Suite
  let apiExit = 0;
  let apiLog = "";
  if (runApi) {
    console.log(
      "\n\x1b[1m\x1b[38;2;138;173;244m=== Phase B: k6 Comprehensive API Load Suite ===\x1b[0m",
    );
    const res = await runCapture(
      [
        "k6",
        "run",
        "-e",
        `TARGET_URL=${apiOrigin}`,
        "-e",
        `AUTH_COOKIE=${authCookie}`,
        "-e",
        `TICKET_ID=${sampleTicketId}`,
        "-e",
        `TEST_MODE=${k6Environment.TEST_MODE}`,
        "tests/k6/api-suite.js",
      ],
      "k6-api.log",
      k6Environment,
    );
    apiExit = res.code;
    apiLog = res.output;
  }

  // Step 7: k6 Browser Web Vitals Suite
  let browserExit = 0;
  let browserLog = "";
  if (runBrowser) {
    console.log(
      "\n\x1b[1m\x1b[38;2;138;173;244m=== Phase C: k6 Browser Journeys & Core Web Vitals ===\x1b[0m",
    );
    const res = await runCapture(
      [
        "k6",
        "run",
        "-e",
        `APP_URL=${previewOrigin}`,
        "-e",
        `AUTH_COOKIE=${authCookie}`,
        "-e",
        `TICKET_ID=${sampleTicketId}`,
        "-e",
        `TEST_MODE=${k6Environment.TEST_MODE}`,
        "tests/k6/browser-suite.js",
      ],
      "k6-browser.log",
      k6Environment,
    );
    browserExit = res.code;
    browserLog = res.output;
  }

  // Parse Metrics & Generate Report
  const apiMetrics = parseK6Metrics(apiLog);
  const browserMetrics = parseK6Metrics(browserLog);

  // Evaluate Automated Quality & Latency Gates
  interface QualityGate {
    name: string;
    target: string;
    actual: string;
    passed: boolean;
  }
  const qualityGates: QualityGate[] = [];

  // Gate 1: Ticket feed query p95 < 50ms
  const feedMs = parseDurationMs(apiMetrics.feedP95);
  if (feedMs !== null) {
    qualityGates.push({
      name: "GET /api/tickets feed p(95)",
      target: "< 50ms",
      actual: `${feedMs.toFixed(2)}ms`,
      passed: feedMs < 50,
    });
  }

  // Gate 2: Ticket mutation p95 < 150ms
  const ticketCreateMs = parseDurationMs(apiMetrics.ticketCreateP95);
  if (ticketCreateMs !== null) {
    qualityGates.push({
      name: "POST /api/tickets p(95)",
      target: "< 150ms",
      actual: `${ticketCreateMs.toFixed(2)}ms`,
      passed: ticketCreateMs < 150,
    });
  }

  // Gate 3: Comment mutation p95 < 150ms
  const commentCreateMs = parseDurationMs(apiMetrics.commentCreateP95);
  if (commentCreateMs !== null) {
    qualityGates.push({
      name: "POST /api/tickets/:id/comments p(95)",
      target: "< 150ms",
      actual: `${commentCreateMs.toFixed(2)}ms`,
      passed: commentCreateMs < 150,
    });
  }

  // Gate 4: API Error rate < 1%
  if (apiMetrics.failedRate !== "N/A") {
    const errorRateVal = parseFloat(apiMetrics.failedRate);
    qualityGates.push({
      name: "API Error Rate",
      target: "< 1.0%",
      actual: apiMetrics.failedRate,
      passed: errorRateVal < 1.0,
    });
  }

  // Gate 5: Lighthouse mobile scores >= 90
  for (const lh of lighthouseSummaries) {
    qualityGates.push({
      name: `Lighthouse Mobile (${lh.pathname})`,
      target: ">= 90",
      actual: `${lh.medianPerformance}/100`,
      passed: lh.medianPerformance >= 90,
    });
  }

  // Identify Bottlenecks & Gate Failures
  const bottlenecks: string[] = [];
  for (const gate of qualityGates) {
    if (!gate.passed) {
      bottlenecks.push(
        `GATE FAILURE: ${gate.name} recorded ${gate.actual}, exceeding target of ${gate.target}.`,
      );
    }
  }

  for (const lh of lighthouseSummaries) {
    if (lh.medianPerformance < 85) {
      bottlenecks.push(
        `Lighthouse: Page \`${lh.pathname}\` score is low (${lh.medianPerformance}/100) — LCP is ${(lh.medianLcpMs / 1000).toFixed(2)}s, TBT is ${Math.round(lh.medianTbtMs)}ms.`,
      );
    }
  }

  // Write Summary Markdown
  const markdownReport = `# Unified Benchmark Report — ${labelArg.toUpperCase()}

- **Date**: ${new Date().toISOString()}
- **Mode**: ${isQuick ? "Quick" : isStress ? "Stress" : "Standard"}
- **Label**: \`${labelArg}\`

---

## 1. Automated Performance & Latency Gates

| Metric Gate | Target | Actual Result | Gate Status |
| :--- | :---: | :---: | :---: |
${qualityGates.map((g) => `| ${g.name} | \`${g.target}\` | **${g.actual}** | ${g.passed ? "✅ PASS" : "❌ FAIL"} |`).join("\n")}

---

## 2. Multi-Page Lighthouse Audits

| Path | Performance | FCP | LCP | TBT | CLS |
| :--- | :---: | :---: | :---: | :---: | :---: |
${
  lighthouseSummaries.length > 0
    ? lighthouseSummaries
        .map(
          (s) =>
            `| \`${s.pathname}\` | **${s.medianPerformance}** | ${(s.medianFcpMs / 1000).toFixed(2)}s | ${(s.medianLcpMs / 1000).toFixed(2)}s | ${Math.round(s.medianTbtMs)}ms | ${s.medianCls} |`,
        )
        .join("\n")
    : "| *(Skipped via filter)* | - | - | - | - | - |"
}

---

## 3. API Load Suite Performance

- **p(95) Response Time**: ${apiMetrics.p95}
- **Feed p(95)**: ${apiMetrics.feedP95} (target < 50ms)
- **Ticket Create p(95)**: ${apiMetrics.ticketCreateP95} (target < 150ms)
- **Comment Create p(95)**: ${apiMetrics.commentCreateP95} (target < 150ms)
- **Average Response Time**: ${apiMetrics.avg}
- **Failure Rate**: ${apiMetrics.failedRate}
- **Checks Passed**: ${apiMetrics.checksPassed} (${apiMetrics.checksPercent})
- **Log**: \`benchmark/out/${labelArg}/k6-api.log\`

---

## 4. Browser Core Web Vitals (k6 Browser)

- **FCP p(95)**: ${browserMetrics.fcpP95} (target < 1.8s)
- **LCP p(95)**: ${browserMetrics.lcpP95} (target < 2.5s)
- **INP p(95)**: ${browserMetrics.inpP95} (target < 200ms)
- **Log**: \`benchmark/out/${labelArg}/k6-browser.log\`

---

## 5. Diagnostics & Quality Analysis

${
  bottlenecks.length > 0
    ? bottlenecks.map((b) => `- ⚠️ ${b}`).join("\n")
    : "- ✅ All performance indicators passed established budgets! No regressions detected."
}
`;

  writeFileSync(join(outDir, "SUMMARY.md"), markdownReport);
  writeFileSync(
    join(outDir, "summary.json"),
    JSON.stringify(
      {
        label: labelArg,
        timestamp: new Date().toISOString(),
        mode: isQuick ? "quick" : isStress ? "stress" : "standard",
        qualityGates,
        lighthouse: lighthouseSummaries,
        apiMetrics,
        browserMetrics,
        bottlenecks,
        apiExit,
        browserExit,
      },
      null,
      2,
    ),
  );

  const gatesPassed = qualityGates.every((g) => g.passed);
  const allPassed = apiExit === 0 && browserExit === 0 && gatesPassed;

  console.log("\n" + "\x1b[38;2;245;169;127m" + "=".repeat(78) + "\x1b[0m");
  if (allPassed) {
    console.log(
      "\x1b[1m\x1b[38;2;166;218;149m✔ Unified Benchmark Completed Successfully (All Gates Passed)!\x1b[0m",
    );
  } else {
    console.log(
      "\x1b[1m\x1b[38;2;237;135;150m✖ Unified Benchmark Completed With Gate or Execution Failures!\x1b[0m",
    );
  }
  console.log(`Detailed Report: \x1b[36m${join(outDir, "SUMMARY.md")}\x1b[0m`);
  console.log("=".repeat(78) + "\x1b[0m\n");

  cleanup();
  process.exit(allPassed ? 0 : 1);
}

main().catch((err) => {
  console.error("\x1b[31mBenchmark suite failed:\x1b[0m", err);
  cleanup();
  process.exit(1);
});
