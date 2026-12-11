/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";

// Em desenvolvimento, /api é encaminhado ao FastAPI local (mesma origem → cookie HttpOnly SameSite=Strict funciona).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    port: 5173,
    proxy: { "/api": { target: process.env.VITE_PROXY_API ?? "http://127.0.0.1:8000", changeOrigin: false } },
  },
  build: { sourcemap: false, chunkSizeWarningLimit: 900 },
  // `e2e/**` são testes do Playwright (runner próprio); o vitest os ignora.
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], css: false, exclude: [...configDefaults.exclude, "e2e/**"] },
});
