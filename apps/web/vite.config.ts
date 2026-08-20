import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  server: {
    port: 3001,
    proxy: {
      "/ui": "http://localhost:3000",
      "/doc": "http://localhost:3000",
      "/api": "http://localhost:3000",
    },
  },
  preview: {
    port: 3001,
    proxy: {
      "/ui": "http://localhost:3000",
      "/doc": "http://localhost:3000",
      "/api": "http://localhost:3000",
    },
  },
  resolve: {
    tsconfigPaths: true,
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
