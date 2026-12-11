import { defineConfig, devices } from "@playwright/test";

// E2E de fumaça do portal público. Roda contra o servidor Vite (`npm run dev`),
// que faz proxy de `/api` para o FastAPI local. Quando o backend NÃO está de pé,
// as chamadas `/api` falham de verdade — é exatamente o cenário "API indisponível"
// exercitado em smoke.spec.ts, sem simulação.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:5280",
    trace: "on-first-retry",
    headless: true,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Porta dedicada e `--strictPort`: nunca reaproveitar um servidor de outro
    // projeto por acaso na 5173; sobe sempre o próprio Vite do MTPrev.
    command: "npm run dev -- --port 5280 --strictPort",
    url: "http://localhost:5280",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
