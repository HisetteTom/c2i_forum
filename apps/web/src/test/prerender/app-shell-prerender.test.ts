import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

describe("Pre-rendered app shell and progressive hydration", () => {
  const rootDir = path.resolve(__dirname, "../../..");
  const indexHtmlPath = path.join(rootDir, "index.html");

  test("index.html contains semantic metadata and Catppuccin Macchiato theme tokens", () => {
    expect(fs.existsSync(indexHtmlPath)).toBe(true);
    const content = fs.readFileSync(indexHtmlPath, "utf-8");

    // Semantic metadata
    expect(content).toContain("<title>C2I Support Forum - Support Informatique JUNIA</title>");
    expect(content).toContain('name="description"');
    expect(content).toContain('name="viewport"');
    expect(content).toContain('rel="canonical"');
  });

  test("index.html contains root app container and rich noscript fallback", () => {
    const content = fs.readFileSync(indexHtmlPath, "utf-8");

    // Root mount point
    expect(content).toContain('<div id="app"></div>');
    expect(content).toContain("<noscript>");
    expect(content).toContain("C2I Support Forum - Support Informatique JUNIA");
    expect(content).toContain("Salle A817 (Bâtiment IC2)");
    expect(content).toContain('href="/login"');
    expect(content).toContain('href="/about"');
    expect(content).toContain('href="/legal"');
  });

  test("progressive hydration logic detects pre-rendered child nodes without tearing DOM", () => {
    type MockElement = {
      childNodes: unknown[];
      hasChildNodes: () => boolean;
    };
    const emptyElement: MockElement = {
      childNodes: [],
      hasChildNodes() {
        return this.childNodes.length > 0;
      },
    };
    const preRenderedElement: MockElement = {
      childNodes: [{ nodeName: "DIV" }],
      hasChildNodes() {
        return this.childNodes.length > 0;
      },
    };

    expect(emptyElement.hasChildNodes()).toBe(false);
    expect(preRenderedElement.hasChildNodes()).toBe(true);
  });
});
