// Diff two bench runs:  bun run benchmark/compare.ts <before-label> <after-label>
// Writes benchmark/out/<after>/COMPARE-<before>.md. Changes inside ±10% are
// flagged as noise — that is the run-to-run spread observed on this setup.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [a, b] = process.argv.slice(2);
if (!a || !b) throw new Error("usage: compare.ts <before> <after>");
const dir = resolve(import.meta.dir, "out");
const load = (l: string) => JSON.parse(readFileSync(join(dir, l, "result.json"), "utf8"));
const A = load(a);
const B = load(b);

const fmt = (x: number | undefined, d = 1) =>
  x === undefined || Number.isNaN(x) ? "–" : x.toFixed(d);
function verdict(before?: number, after?: number, higherIsBetter = false) {
  if (before === undefined || after === undefined || before === 0) return "";
  const delta = (after - before) / before;
  if (Math.abs(delta) < 0.1) return `${(delta * 100).toFixed(0)}% (noise)`;
  const better = higherIsBetter ? delta > 0 : delta < 0;
  return `${delta > 0 ? "+" : ""}${(delta * 100).toFixed(0)}% ${better ? "✅" : "❌"}`;
}

const lines = [
  `# ${a} → ${b}`,
  "",
  `- before: \`${A.commit}\` ${A.date}`,
  `- after:  \`${B.commit}\` ${B.date}`,
  "",
];

if (A.api && B.api) {
  lines.push("## API p95 (ms)", "", "| Endpoint | before | after | Δ |", "|---|---:|---:|---|");
  for (const name of Object.keys({ ...A.api.endpoints, ...B.api.endpoints }).sort()) {
    const x = A.api.endpoints[name]?.["p(95)"];
    const y = B.api.endpoints[name]?.["p(95)"];
    lines.push(`| ${name} | ${fmt(x)} | ${fmt(y)} | ${verdict(x, y)} |`);
  }
  lines.push(
    `| **req/s** | ${fmt(A.api.rps)} | ${fmt(B.api.rps)} | |`,
    `| **error %** | ${fmt(A.api.failedPct, 2)} | ${fmt(B.api.failedPct, 2)} | |`,
    "",
  );
  lines.push(
    "### Server CPU avg % during load",
    "",
    `before ${fmt(A.api.containers?.server?.cpuAvg, 0)} → after ${fmt(B.api.containers?.server?.cpuAvg, 0)} ${verdict(A.api.containers?.server?.cpuAvg, B.api.containers?.server?.cpuAvg)}`,
    "",
  );
}
if (A.capacity && B.capacity) {
  lines.push(
    "## Capacity",
    "",
    `visits/s: ${fmt(A.capacity.visitsPerSec)} → ${fmt(B.capacity.visitsPerSec)} ${verdict(A.capacity.visitsPerSec, B.capacity.visitsPerSec, true)}`,
    "",
  );
}
if (A.lighthouse && B.lighthouse) {
  lines.push(
    "## Lighthouse (median)",
    "",
    "| Page | Form | Perf | LCP s | TBT ms | JS kB |",
    "|---|---|---|---|---|---|",
  );
  for (const r of B.lighthouse) {
    const o = A.lighthouse.find(
      (x: { label: string; formFactor: string }) =>
        x.label === r.label && x.formFactor === r.formFactor,
    );
    lines.push(
      `| ${r.label} | ${r.formFactor} | ${o?.perf ?? "–"} → ${r.perf} | ${fmt(o?.lcp / 1000, 2)} → ${fmt(r.lcp / 1000, 2)} ${verdict(o?.lcp, r.lcp)} | ${fmt(o?.tbt, 0)} → ${fmt(r.tbt, 0)} | ${fmt(o?.jsKB, 0)} → ${fmt(r.jsKB, 0)} ${verdict(o?.jsKB, r.jsKB)} |`,
    );
  }
}
const out = join(dir, b, `COMPARE-${a}.md`);
writeFileSync(out, lines.join("\n") + "\n");
console.log(lines.join("\n"));
console.log(`\n-> ${out}`);
