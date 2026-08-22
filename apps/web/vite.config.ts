import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  server: {
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3001,
    host: process.env.HOST || true,
    proxy: {
      "/ui": "http://localhost:3000",
      "/doc": "http://localhost:3000",
      "/api": "http://localhost:3000",
    },
  },
  preview: {
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3001,
    host: process.env.HOST || true,
    proxy: {
      "/ui": "http://localhost:3000",
      "/doc": "http://localhost:3000",
      "/api": "http://localhost:3000",
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/@sentry")) {
            return "vendor-sentry";
          }
          if (id.includes("node_modules/@phosphor-icons")) {
            return "vendor-icons";
          }
          if (id.includes("node_modules/@base-ui")) {
            return "vendor-ui";
          }
          if (
            id.includes("node_modules/@tanstack/react-router") ||
            id.includes("node_modules/@tanstack/react-query")
          ) {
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
  ],
});
