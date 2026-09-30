import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const DIST_DIR = join(import.meta.dirname, "../apps/web/dist");
const ASSETS_DIR = join(DIST_DIR, "assets");
const BUDGET_GZIP_BYTES = 150 * 1024; // 150 kB

async function main() {
  const indexHtmlPath = join(DIST_DIR, "index.html");
  let indexHtml: string;
  try {
    indexHtml = await readFile(indexHtmlPath, "utf8");
  } catch {
    console.error("❌ apps/web/dist/index.html not found. Run `bun run --filter web build` first.");
    process.exit(1);
  }

  // 1. Find entry script
  const entryMatch = indexHtml.match(/<script type="module"[^>]*src="\/assets\/([^"]+)"/);
  if (!entryMatch) {
    console.error("❌ Failed to find entry module script in index.html");
    process.exit(1);
  }
  const entryFileName = entryMatch[1];

  // 2. Find login.lazy chunk
  const assetFiles = await readdir(ASSETS_DIR);
  const loginLazyFileName = assetFiles.find(
    (file) => file.startsWith("login.lazy-") && file.endsWith(".js"),
  );

  if (!loginLazyFileName) {
    console.error("❌ Failed to find login.lazy-*.js chunk in assets directory");
    process.exit(1);
  }

  // 3. Trace dependencies
  const visited = new Set<string>();
  const queue = [entryFileName, loginLazyFileName];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const filePath = join(ASSETS_DIR, current);
    let code: string;
    try {
      code = await readFile(filePath, "utf8");
    } catch {
      continue;
    }

    // Match static ES imports: import ... from "./filename.js"
    const staticImportRegex = /import\s*(?:(?:{[^}]*}|[^{}]+)\s*from\s*)?["']\.\/([^"']+\.js)["']/g;
    let match: RegExpExecArray | null;
    while ((match = staticImportRegex.exec(code)) !== null) {
      const dep = match[1];
      if (!visited.has(dep)) {
        queue.push(dep);
      }
    }
  }

  // 4. Heavy module isolation assertions
  const forbiddenModules = ["markdown-editor", "category-icon-pack", "skeleton", "esm-DaNtuftZ"];
  const leakedHeavyModules = Array.from(visited).filter((file) =>
    forbiddenModules.some((forbidden) => file.includes(forbidden)),
  );

  if (leakedHeavyModules.length > 0) {
    console.error(
      `❌ Heavy authenticated chunks leaked into initial /login bundle: ${leakedHeavyModules.join(", ")}`,
    );
    process.exit(1);
  }

  // 5. Calculate sizes
  let totalRawBytes = 0;
  let totalGzipBytes = 0;

  console.log("\n📦 Bundle Budget Audit: Public /login Initial Payload");
  console.log("=".repeat(75));
  console.log(`${"Chunk File".padEnd(42)} ${"Minified".padStart(12)} ${"Gzipped".padStart(14)}`);
  console.log("-".repeat(75));

  for (const file of Array.from(visited).sort()) {
    const filePath = join(ASSETS_DIR, file);
    const content = await readFile(filePath);
    const gzipped = gzipSync(content);
    totalRawBytes += content.byteLength;
    totalGzipBytes += gzipped.byteLength;

    const rawStr = `${(content.byteLength / 1024).toFixed(2)} kB`;
    const gzipStr = `${(gzipped.byteLength / 1024).toFixed(2)} kB`;
    console.log(`${file.padEnd(42)} ${rawStr.padStart(12)} ${gzipStr.padStart(14)}`);
  }

  console.log("=".repeat(75));
  const totalRawKb = (totalRawBytes / 1024).toFixed(2);
  const totalGzipKb = (totalGzipBytes / 1024).toFixed(2);
  const budgetKb = (BUDGET_GZIP_BYTES / 1024).toFixed(2);

  console.log(`TOTAL MINIFIED SIZE: ${totalRawKb} kB`);
  console.log(`TOTAL GZIPPED SIZE:  ${totalGzipKb} kB (Budget: < ${budgetKb} kB)`);

  if (totalGzipBytes > BUDGET_GZIP_BYTES) {
    console.error(
      `\n❌ BUDGET EXCEEDED: Initial /login JS bundle is ${totalGzipKb} kB, exceeding the ${budgetKb} kB budget by ${(totalGzipBytes - BUDGET_GZIP_BYTES) / 1024} kB!`,
    );
    process.exit(1);
  }

  console.log(`\n✅ PASS: Bundle size is within budget (${totalGzipKb} kB / ${budgetKb} kB).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
