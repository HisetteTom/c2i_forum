import type { Plugin } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { tracewayDebugIds } from "@tracewayapp/bundler-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

const serverUrl = process.env.VITE_SERVER_URL || "http://localhost:3000";

const preloadFontsPlugin: Plugin = {
  name: "preload-fonts",
  transformIndexHtml(html, ctx) {
    if (!ctx.bundle) return html;
    const fontPreloads = Object.keys(ctx.bundle)
      .filter(
        (fileName) =>
          (fileName.includes("inter-latin-wght-normal") ||
            fileName.includes("jetbrains-mono-latin-wght-normal")) &&
          fileName.endsWith(".woff2") &&
          !fileName.includes("-ext-"),
      )
      .map(
        (fileName) =>
          `<link rel="preload" href="/${fileName}" as="font" type="font/woff2" crossorigin />`,
      )
      .join("\n    ");

    return fontPreloads ? html.replace("</head>", `    ${fontPreloads}\n  </head>`) : html;
  },
};

export default defineConfig({
  server: {
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3001,
    host: process.env.HOST || true,
    proxy: {
      "/ui": { target: serverUrl, changeOrigin: true, secure: false },
      "/doc": { target: serverUrl, changeOrigin: true, secure: false },
      "/api": { target: serverUrl, changeOrigin: true, secure: false },
    },
  },
  preview: {
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3001,
    host: process.env.HOST || true,
    proxy: {
      "/ui": { target: serverUrl, changeOrigin: true, secure: false },
      "/doc": { target: serverUrl, changeOrigin: true, secure: false },
      "/api": { target: serverUrl, changeOrigin: true, secure: false },
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    sourcemap: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/@phosphor-icons")) {
            return "vendor-icons";
          }
          if (
            id.includes("node_modules/@tracewayapp") ||
            id.includes("node_modules/rrweb") ||
            id.includes("node_modules/fflate")
          ) {
            return "vendor-telemetry";
          }
          if (id.includes("node_modules/@base-ui") || id.includes("node_modules/@floating-ui")) {
            return "vendor-ui";
          }
          if (id.includes("node_modules/@tanstack")) {
            return "vendor-router";
          }
        },
      },
    },
  },
  plugins: [
    tailwindcss(),
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
    tracewayDebugIds(),
    preloadFontsPlugin,
  ],
});
