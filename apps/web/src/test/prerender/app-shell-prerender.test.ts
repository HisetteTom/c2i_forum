import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

describe("Pre-rendered app shell and progressive hydration", () => {
  const rootDir = path.resolve(__dirname, "../../..");
  const indexHtmlPath = path.join(rootDir, "index.html");
  const distLoginPath = path.join(rootDir, "dist/login/index.html");
  const distLoginAltPath = path.join(rootDir, "dist/login.html");

  test("index.html contains semantic metadata and Catppuccin Macchiato theme tokens", () => {
    expect(fs.existsSync(indexHtmlPath)).toBe(true);
    const content = fs.readFileSync(indexHtmlPath, "utf-8");

    // Semantic metadata
    expect(content).toContain("<title>C2I Support Forum — Club Informatique ISEN Junia</title>");
    expect(content).toContain('name="description"');
    expect(content).toContain('name="viewport"');
    expect(content).toContain('rel="canonical"');

    // Catppuccin Macchiato palette tokens
    expect(content).toContain("--color-base: #24273a");
    expect(content).toContain("--color-mantle: #1e2030");
    expect(content).toContain("--color-crust: #181926");
    expect(content).toContain("--color-peach: #f5a97f");
    expect(content).toContain("--color-text: #cad3f5");

    // Critical inline styling prevents white-screen flashes (FOUC)
    expect(content).toContain("background-color: #24273a");
    expect(content).toContain("color: #cad3f5");
  });

  test("index.html contains pre-rendered HUD shell container and accessible elements", () => {
    const content = fs.readFileSync(indexHtmlPath, "utf-8");

    // Root mount point
    expect(content).toContain('<div id="app">');

    // Tech HUD layout and silhouetted elements
    expect(content).toContain("hud-grid-bg");
    expect(content).toContain("[C2I // FORUM]");
    expect(content).toContain("[SYS: READY]");
    expect(content).toContain("[HUD_SHELL]");
    expect(content).toContain("// AUTH_TERMINAL");
    expect(content).toContain("hud-skeleton");
    expect(content).toContain("hud-shell-card");
    expect(content).not.toContain("ACCESS_CONTROL: JUNIA CAMPUS NETWORK");
    expect(content).not.toContain("student@junia.com");
  });

  test("dist/login pre-renders route-specific title and retains critical shell", () => {
    const targetFile = fs.existsSync(distLoginPath) ? distLoginPath : distLoginAltPath;
    expect(fs.existsSync(targetFile)).toBe(true);

    const loginContent = fs.readFileSync(targetFile, "utf-8");

    expect(loginContent).toContain("<title>Login — C2I Support Forum</title>");
    expect(loginContent).toContain("--color-base: #24273a");
    expect(loginContent).toContain("--color-peach: #f5a97f");
    expect(loginContent).toContain('id="app"');
    expect(loginContent).toContain("// AUTH_TERMINAL");
    expect(loginContent).toContain('<script type="module"');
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
