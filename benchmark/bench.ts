// One-command prod-like benchmark: frontend (Lighthouse, all pages) + backend
// (multi-user k6 load + capacity ramp + Postgres query stats + container CPU).
//
//   bun run benchmark/bench.ts <label> [--profile=growth] [--skip=lighthouse,api,capacity]
//                                      [--runs=5] [--mode=standard|peak|campus|quick] [--no-build] [--no-seed]
//                                      [--sessions=200]  (campus mode wants --sessions=1000)
//
// Output: benchmark/out/<label>/REPORT.md (+ raw JSON). Compare two runs with
//   bun run benchmark/compare.ts <labelA> <labelB>
//
// Requires: docker (user in `docker` group), k6 on PATH, Playwright chromium.
// Never targets prod: everything runs against the local bench stack.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const flag = (n: string, d: string) =>
  args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1] ?? d;
const label =
  args.find((a) => !a.startsWith("--")) ?? `run-${new Date().toISOString().slice(0, 16)}`;
const profile = flag("profile", "growth");
const mode = flag("mode", "standard");
const runs = flag("runs", "5");
const skip = new Set(flag("skip", "").split(",").filter(Boolean));
const LOADGEN_CPUS = flag("loadgen-cpus", "8-15");
const root = resolve(import.meta.dir, "..");
const stackDir = join(root, "benchmark/stack");
const outDir = join(root, "benchmark/out", label);
mkdirSync(outDir, { recursive: true });
const port = process.env.BENCH_PORT ?? "8443";
const origin = `https://localhost:${port}`;
const compose = ["docker", "compose", "-f", join(stackDir, "docker-compose.bench.yml")];

async function sh(
  cmd: string[],
  opts: { cwd?: string; quiet?: boolean; env?: Record<string, string> } = {},
) {
  const p = Bun.spawn(cmd, {
    cwd: opts.cwd ?? root,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, ...opts.env },
  });
  const [out, err] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
  ]);
  const code = await p.exited;
  if (!opts.quiet) process.stdout.write(out);
  if (code !== 0) throw new Error(`${cmd.join(" ")} -> ${code}\n${err.slice(-2000)}`);
  return out;
}
const psql = (sql: string) =>
  sh(
    [
      ...compose,
      "exec",
      "-T",
      "postgres",
      "psql",
      "-U",
      "postgres",
      "-d",
      "c2i_forum",
      "-X",
      "-A",
      "-t",
      "-F",
      "\t",
      "-c",
      sql,
    ],
    {
      quiet: true,
    },
  );

// CPU caps from docker-compose.bench.yml (100% = one bench-host core).
const CPU_CAPS = new Map([
  ["server", 1.0],
  ["postgres", 0.8],
  ["caddy", 0.3],
  ["web", 0.2],
  ["rustfs", 0.2],
]);
const statsTable = (stats: ContainerStats) => [
  "| Container | CPU cap | CPU avg % | CPU p95 % | p95 % of cap | Mem max MiB |",
  "|---|---:|---:|---:|---:|---:|",
  ...Object.entries(stats).map(([k, v]) => {
    const cap = CPU_CAPS.get(k);
    return `| ${k} | ${cap ?? "-"} | ${v.cpuAvg.toFixed(0)} | ${v.cpuP95.toFixed(0)} | ${cap ? (v.cpuP95 / cap).toFixed(0) + "%" : "-"} | ${v.memMaxMiB.toFixed(0)} |`;
  }),
];

// Sample per-container CPU/mem while a phase runs.
function startStatsSampler() {
  const samples: Record<string, { cpu: number[]; mem: number[] }> = {};
  let stop = false;
  const loop = (async () => {
    while (!stop) {
      try {
        const out = await sh(
          ["docker", "stats", "--no-stream", "--format", "{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"],
          { quiet: true },
        );
        for (const line of out.trim().split("\n")) {
          const [name, cpu, mem] = line.split("\t");
          if (!name?.startsWith("c2i_bench")) continue;
          const s = (samples[name.replace(/^c2i_bench-|-1$/g, "")] ??= { cpu: [], mem: [] });
          s.cpu.push(parseFloat(cpu!));
          const m = mem!.split("/")[0]!.trim();
          s.mem.push(parseFloat(m) * (m.endsWith("GiB") ? 1024 : m.endsWith("KiB") ? 1 / 1024 : 1));
        }
      } catch {}
    }
  })();
  return async () => {
    stop = true;
    await loop;
    const pct = (xs: number[], q: number) =>
      [...xs].sort((a, b) => a - b)[Math.floor(xs.length * q)] ?? 0;
    return Object.fromEntries(
      Object.entries(samples).map(([k, v]) => [
        k,
        {
          cpuAvg: v.cpu.reduce((a, b) => a + b, 0) / v.cpu.length,
          cpuP95: pct(v.cpu, 0.95),
          memMaxMiB: Math.max(...v.mem),
        },
      ]),
    );
  };
}

async function k6(script: string, k6Mode: string, summaryName: string) {
  const summaryPath = join(outDir, summaryName);
  const cmd = [
    "taskset",
    "-c",
    LOADGEN_CPUS,
    "k6",
    "run",
    "--quiet",
    "-e",
    `BASE_URL=${origin}`,
    "-e",
    `MODE=${k6Mode}`,
    "-e",
    `SUMMARY_PATH=${summaryPath}`,
    "-e",
    `SESSIONS_FILE=${join(root, "benchmark/.data/sessions.json")}`,
    script,
  ];
  const p = Bun.spawn(cmd, {
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, K6_NO_USAGE_REPORT: "true" },
  });
  const [o, e] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  const code = await p.exited;
  writeFileSync(join(outDir, summaryName.replace(".json", ".log")), o + e);
  return { code, summary: JSON.parse(readFileSync(summaryPath, "utf8")) };
}

type Metric = { values: Record<string, number> };
function endpointTable(summary: { metrics: Record<string, Metric> }) {
  const rows: string[] = [];
  const json: Record<string, Record<string, number>> = {};
  for (const [key, m] of Object.entries(summary.metrics)) {
    const match = key.match(/^http_req_duration\{name:(.+)\}$/);
    if (!match) continue;
    const v = m.values;
    json[match[1]!] = v;
    if (!v.count) continue;
    rows.push(
      `| ${match[1]} | ${v.count} | ${v.med?.toFixed(1)} | ${v["p(95)"]?.toFixed(1)} | ${v["p(99)"]?.toFixed(1)} | ${v.max?.toFixed(0)} |`,
    );
  }
  rows.sort();
  return {
    md: [
      "| Endpoint | reqs | p50 ms | p95 ms | p99 ms | max ms |",
      "|---|---:|---:|---:|---:|---:|",
      ...rows,
    ].join("\n"),
    json,
  };
}

const report: string[] = [];
type ContainerStats = Record<string, { cpuAvg: number; cpuP95: number; memMaxMiB: number }>;
type BenchResult = {
  label: string;
  profile: string;
  mode: string;
  date: string;
  commit?: string;
  dataset?: Record<string, number>;
  api?: {
    k6Exit: number;
    rps: number;
    failedPct: number;
    rateLimited: number;
    streamConnects: number;
    streamDrops: number;
    iterations: number;
    endpoints: Record<string, Record<string, number>>;
    containers: ContainerStats;
  };
  capacity?: {
    visitsPerSec: number;
    reqPerSec: number;
    p95: number;
    maxVus: number;
    dropped: number;
    containers: ContainerStats;
  };
  lighthouse?: { label: string; formFactor: string; perf: number; lcp: number }[];
};
const result: BenchResult = { label, profile, mode, date: new Date().toISOString() };
const git = (await sh(["git", "rev-parse", "--short", "HEAD"], { quiet: true })).trim();
const dirty =
  (await sh(["git", "status", "--porcelain", "--untracked-files=no"], { quiet: true })).trim() !==
  "";
result.commit = git + (dirty ? "+dirty" : "");

// Results are only comparable on a quiet host: other jobs steal the pinned
// cores and CFS throttling then inflates every latency.
const { loadavg, cpus } = await import("node:os");
const hostLoad = loadavg()[0]!;
const hostBusy = hostLoad > cpus().length / 4;
if (hostBusy)
  console.warn(
    `⚠️  host load ${hostLoad.toFixed(1)} on ${cpus().length} threads — results will be noisy`,
  );
console.log(`\n=== c2i bench "${label}" @ ${result.commit} | data=${profile} | load=${mode} ===\n`);

if (!args.includes("--no-build")) {
  console.log("[1] building prod images (server dist + nginx web)...");
  await sh([...compose, "build"], { quiet: true });
}
console.log("[2] starting stack...");
await sh([...compose, "up", "-d", "--wait"], { quiet: true });

if (!args.includes("--no-seed")) {
  console.log(`[3] seeding profile=${profile}...`);
  await sh([
    "bun",
    "run",
    "benchmark/seed-bench.ts",
    `--profile=${profile}`,
    `--sessions=${flag("sessions", "200")}`,
  ]);
}
const counts = await psql(
  `select relname, n_live_tup from pg_stat_user_tables where relname in ('user','ticket','comment','notification') order by 1`,
);
result.dataset = Object.fromEntries(
  counts
    .trim()
    .split("\n")
    .map((l) => l.split("\t"))
    .map(([k, v]) => [k, Number(v)]),
);

// Warm-up: JIT, pg buffers, Caddy TLS — excluded from results.
console.log("[4] warm-up (20s, discarded)...");
await k6("tests/k6/bench-api.js", "quick", "warmup.json").catch(() => undefined);

report.push(
  `# Benchmark — ${label}`,
  "",
  `- Date: ${result.date}`,
  `- Commit: \`${result.commit}\` (branch perf/optimization-session)`,
  `- Data profile: **${profile}** — ${Object.entries(result.dataset ?? {})
    .map(([k, v]) => `${v} ${k}`)
    .join(", ")}`,
  `- Stack: prod images (built server dist, nginx web) behind Caddy (prod site block), Postgres w/ prod postgresql.conf`,
  `- Host load at start: ${hostLoad.toFixed(1)} (${cpus().length} threads)${hostBusy ? " — ⚠️ **busy host, do not compare these numbers**" : ""}`,
  `- CPU: forum containers pinned to cores 0-3, quota-capped (server 1.0, pg 0.8, caddy 0.3, web 0.2, rustfs 0.2) ≈ prod VPS throughput; load generators on cores ${LOADGEN_CPUS}`,
  "",
);

if (!skip.has("api")) {
  console.log(`[5] k6 realistic multi-user load (mode=${mode})...`);
  await psql("select extensions.pg_stat_statements_reset()");
  const stopStats = startStatsSampler();
  const { code, summary } = await k6("tests/k6/bench-api.js", mode, "k6-api.json");
  const stats = await stopStats();
  const t = endpointTable(summary);
  const m = summary.metrics;
  const iterations = m.iterations?.values.count ?? 0;
  const failed =
    (m["http_req_failed{kind:read}"]?.values.rate ?? m.http_req_failed?.values.rate ?? 0) * 100;
  const streamConnects = m.stream_connects?.values.count ?? 0;
  const streamDrops = m.stream_drops?.values.count ?? 0;
  const rps = m.http_reqs?.values.rate ?? 0;
  const rl = m.rate_limited_429?.values.count ?? 0;
  const top = await psql(`
    select calls, round(total_exec_time::numeric,1), round(mean_exec_time::numeric,3), round(max_exec_time::numeric,1),
           left(regexp_replace(query, '\\s+', ' ', 'g'), 140)
    from extensions.pg_stat_statements
    where dbid = (select oid from pg_database where datname = 'c2i_forum') and query !~* '^(select \\$1|begin|commit|set )'
    order by total_exec_time desc limit 12`);
  result.api = {
    k6Exit: code,
    rps,
    failedPct: failed,
    rateLimited: rl,
    streamConnects,
    streamDrops,
    iterations,
    endpoints: t.json,
    containers: stats,
  };
  report.push(
    `## Backend — realistic load (\`${mode}\`)`,
    "",
    `- Throughput: **${rps.toFixed(1)} req/s**, errors **${failed.toFixed(2)}%**, 429s: **${rl}**, k6 thresholds: ${code === 0 ? "✅ pass" : "❌ fail"}`,
    `- SSE notification streams: ${streamConnects} connects, **${streamDrops} dropped by server before 24s** (healthy = 0)`,
    `- Read p95 (all): **${m["http_req_duration{kind:read}"]?.values["p(95)"]?.toFixed(1)} ms**, write p95: **${m["http_req_duration{kind:write}"]?.values["p(95)"]?.toFixed(1)} ms**`,
    "",
    t.md,
    "",
    "### Container usage during load",
    "",
    ...statsTable(stats),
    "",
    "### Top Postgres statements (by total time during load)",
    "",
    "| calls | total ms | mean ms | max ms | query |",
    "|---:|---:|---:|---:|---|",
    ...top
      .trim()
      .split("\n")
      .filter(Boolean)
      .map(
        (l) =>
          `| ${l
            .split("\t")
            .map((c) => c.replaceAll("|", "\\|"))
            .join(" | ")} |`,
      ),
    "",
  );
}

if (!skip.has("capacity")) {
  console.log("[6] k6 capacity ramp (dashboard visits/s until p95>1s or errors>5%)...");
  const stopCapStats = startStatsSampler();
  const { summary } = await k6("tests/k6/bench-api.js", "capacity", "k6-capacity.json");
  const capStats = await stopCapStats();
  const m = summary.metrics;
  const visits = m.iterations?.values.rate ?? 0;
  const maxVus = m.vus_max?.values.max ?? 0;
  const dur = m["http_req_duration{scenario_kind:capacity}"]?.values ?? m.http_req_duration.values;
  result.capacity = {
    visitsPerSec: visits,
    reqPerSec: m.http_reqs.values.rate,
    p95: dur["p(95)"],
    maxVus,
    dropped: m.dropped_iterations?.values.count ?? 0,
    containers: capStats,
  };
  report.push(
    "## Backend — capacity ramp",
    "",
    `Open-model ramp 5 → 400 dashboard visits/s (5 requests each), aborted when p95 > 1s or errors > 5%.`,
    "",
    `- Sustained avg: **${visits.toFixed(1)} visits/s** (${m.http_reqs.values.rate.toFixed(0)} req/s), overall p95 ${dur["p(95)"]?.toFixed(0)} ms, dropped iterations ${result.capacity?.dropped ?? 0}`,
    `- Look at \`k6-capacity.log\` for the moment thresholds tripped (= the knee).`,
    "",
    "### Container usage during the ramp (who saturates first)",
    "",
    ...statsTable(capStats),
    "",
  );
}

if (!skip.has("lighthouse")) {
  console.log(`[7] Lighthouse: all pages × mobile/desktop × ${runs} runs...`);
  await sh([
    "bun",
    "run",
    "benchmark/lighthouse-all.ts",
    outDir,
    `--runs=${runs}`,
    `--cpus=${LOADGEN_CPUS}`,
  ]);
  result.lighthouse = JSON.parse(readFileSync(join(outDir, "lighthouse.json"), "utf8"));
  report.push(
    "## Frontend — Lighthouse (median of " + runs + " runs)",
    "",
    "Mobile = Lighthouse default (simulated slow 4G, 4× CPU slowdown). Desktop = `--preset=desktop`.",
    "",
    readFileSync(join(outDir, "lighthouse.md"), "utf8"),
  );
}

writeFileSync(join(outDir, "result.json"), JSON.stringify(result, null, 2));
writeFileSync(join(outDir, "REPORT.md"), report.join("\n"));
console.log(`\nReport: ${join(outDir, "REPORT.md")}`);
if (args.includes("--down")) await sh([...compose, "down"], { quiet: true });
