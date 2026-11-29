// End-to-end tests (PLAN.md §20.5). Run with `npm run test:e2e`. First time on a machine: `npx playwright install chromium`.
// Playwright starts the dev server itself with mock AI and network, its own database and no PIN, so the tests
// never call a paid API. If a server is already running on port 3000 it is reused as is.
import { defineConfig, devices } from "@playwright/test";

const PORT = 3000;

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    // Optional: point at an already-installed Chromium instead of `npx playwright install` (e.g. in a cloud container).
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [{ name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: "npm run dev",
    url: `http://localhost:${PORT}/api/demo/scenarios`,
    reuseExistingServer: true,
    timeout: 120_000,
    env: { AI_MODE: "mock", NET_MODE: "mock", APP_PIN: "", DATABASE_PATH: "./data/e2e.db" },
  },
});
