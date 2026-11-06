// Lighthouse over every route, mobile + desktop, logged-out + logged-in,
// against the prod-like bench stack (nginx + Caddy, zstd/gzip, TLS).
//
//   bun run benchmark/lighthouse-all.ts <outDir> [--runs=5] [--cpus=8-15]
//
// Reports the MEDIAN of N runs per (page, form factor) — single Lighthouse
// runs are noisy (±10% seen in benchmark/out/after/AFTER.md).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const outDir = resolve(args.find((a) => !a.startsWith("--")) ?? "benchmark/out/lighthouse");
const runs = Number(args.find((a) => a.startsWith("--runs="))?.split("=")[1] ?? "5");
const cpus = args.find((a) => a.startsWith("--cpus="))?.split("=")[1] ?? "8-15";
const sessionsFile = resolve(import.meta.dir, ".data/sessions.json");
const { origin, sessions } = JSON.parse(readFileSync(sessionsFile, "utf8")) as {
  origin: string;
  sessions: { email: string; role: string; cookie: string }[];
};
const student = sessions.find((s) => s.role === "STUDENT")!;
const admin = sessions.find((s) => s.role === "ADMIN")!;

async function firstTicketId() {
  const res = await fetch(`${origin}/api/tickets?limit=1`, {
    headers: { Cookie: student.cookie },
    tls: { rejectUnauthorized: false },
  });
  const body = (await res.json()) as { tickets: { id: string }[] };
  return body.tickets[0]!.id;
}

type Target = { label: string; path: string; cookie?: string };
const ticketId = await firstTicketId();
const targets: Target[] = [
  { label: "home", path: "/" },
  { label: "login", path: "/login" },
  { label: "about", path: "/about" },
  { label: "legal", path: "/legal" },
  { label: "dashboard (student)", path: "/dashboard", cookie: student.cookie },
  {
    label: "ticket detail (student)",
    path: `/dashboard?ticketId=${ticketId}`,
    cookie: student.cookie,
  },
  { label: "dashboard (admin)", path: "/dashboard", cookie: admin.cookie },
];
const formFactors = ["mobile", "desktop"] as const;

const chromePath = (() => {
  const glob = new Bun.Glob(".cache/ms-playwright/chromium-*/chrome-linux64/chrome");
  return [...glob.scanSync({ cwd: resolve(import.meta.dir, ".."), absolute: true })].sort().at(-1);
})();
if (!chromePath) throw new Error("Playwright chromium missing: bun run test:e2e:install");

type Row = {
  label: string;
  path: string;
  formFactor: string;
  perf: number;
  fcp: number;
  lcp: number;
  tbt: number;
  cls: number;
  si: number;
  ttfb: number;
  totalKB: number;
  jsKB: number;
  requests: number;
  scores: number[];
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

mkdirSync(join(outDir, "lighthouse"), { recursive: true });
const rows: Row[] = [];

for (const t of targets) {
  for (const ff of formFactors) {
    const results: Row[] = [];
    for (let i = 1; i <= runs; i++) {
      const slug = `${t.label.replace(/[^a-z0-9]+/gi, "-")}-${ff}-${i}`;
      const base = join(outDir, "lighthouse", slug);
      const cmd = [
        "taskset",
        "-c",
        cpus,
        resolve(import.meta.dir, "../node_modules/.bin/lighthouse"),
        `${origin}${t.path}`,
        "--output=json",
        "--output=html",
        `--output-path=${base}`,
        "--only-categories=performance",
        "--quiet",
        `--chrome-path=${chromePath}`,
        "--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage --ignore-certificate-errors",
        ...(ff === "desktop" ? ["--preset=desktop"] : []),
        ...(t.cookie ? [`--extra-headers=${JSON.stringify({ Cookie: t.cookie })}`] : []),
      ];
      const proc = Bun.spawn(cmd, {
        stdout: "ignore",
        stderr: "pipe",
        env: { ...process.env, CHROME_PATH: chromePath },
      });
      const code = await proc.exited;
      if (code !== 0) {
        console.error(`  ✖ ${slug}: ${(await new Response(proc.stderr).text()).slice(-400)}`);
        continue;
      }
      const lhr = JSON.parse(readFileSync(`${base}.report.json`, "utf8"));
      const a = lhr.audits;
      const final = new URL(lhr.finalDisplayedUrl).pathname;
      if (final !== t.path.split("?")[0]) console.warn(`  ⚠ ${slug} redirected to ${final}`);
      const items = a["resource-summary"]?.details?.items ?? [];
      const by = (type: string) =>
        items.find((x: { resourceType: string }) => x.resourceType === type);
      results.push({
        label: t.label,
        path: t.path,
        formFactor: ff,
        perf: Math.round((lhr.categories.performance.score ?? 0) * 100),
        fcp: a["first-contentful-paint"].numericValue,
        lcp: a["largest-contentful-paint"].numericValue,
        tbt: a["total-blocking-time"].numericValue,
        cls: a["cumulative-layout-shift"].numericValue,
        si: a["speed-index"].numericValue,
        ttfb: a["server-response-time"]?.numericValue ?? 0,
        totalKB: (by("total")?.transferSize ?? 0) / 1024,
        jsKB: (by("script")?.transferSize ?? 0) / 1024,
        requests: by("total")?.requestCount ?? 0,
        scores: [],
      });
    }
    if (!results.length) continue;
    const pick = (k: keyof Row) => median(results.map((r) => r[k] as number));
    const row: Row = {
      ...results[0]!,
      perf: pick("perf"),
      fcp: pick("fcp"),
      lcp: pick("lcp"),
      tbt: pick("tbt"),
      cls: pick("cls"),
      si: pick("si"),
      ttfb: pick("ttfb"),
      totalKB: pick("totalKB"),
      jsKB: pick("jsKB"),
      requests: pick("requests"),
      scores: results.map((r) => r.perf),
    };
    rows.push(row);
    console.log(
      `  ${t.label.padEnd(26)} ${ff.padEnd(7)} perf=${row.perf} [${row.scores.join(",")}] LCP=${(row.lcp / 1000).toFixed(2)}s TBT=${Math.round(row.tbt)}ms JS=${row.jsKB.toFixed(0)}KB`,
    );
  }
}

writeFileSync(join(outDir, "lighthouse.json"), JSON.stringify(rows, null, 2));
const md = [
  "| Page | Form | Perf (median) | runs | FCP | LCP | TBT | CLS | SI | TTFB | JS kB | Total kB | Req |",
  "|---|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
  ...rows.map(
    (r) =>
      `| ${r.label} | ${r.formFactor} | **${r.perf}** | ${r.scores.join(" ")} | ${(r.fcp / 1000).toFixed(2)}s | ${(r.lcp / 1000).toFixed(2)}s | ${Math.round(r.tbt)}ms | ${r.cls.toFixed(3)} | ${(r.si / 1000).toFixed(2)}s | ${Math.round(r.ttfb)}ms | ${r.jsKB.toFixed(0)} | ${r.totalKB.toFixed(0)} | ${r.requests} |`,
  ),
].join("\n");
writeFileSync(join(outDir, "lighthouse.md"), md + "\n");
console.log(`\n${md}\n`);
