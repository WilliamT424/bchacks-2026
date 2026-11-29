// Browser tests (PLAN.md §20.5). Builds the app and starts it in mock modes, so no run calls a real service.
// The server keeps its database in memory and signs with a throwaway key: ./data is never touched.
import { generateKeyPairSync } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3123;
const baseURL = `http://localhost:${PORT}`;
const signingKey = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" });

export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } }],
  webServer: {
    command: `npm run build && npm run start -- --port ${PORT}`,
    url: baseURL,
    // Always a fresh server: one already on this port could be live, or hold real appraisals.
    reuseExistingServer: false,
    timeout: 300_000,
    // These override anything in a local .env file.
    env: {
      AI_MODE: "mock",
      NET_MODE: "mock",
      APP_PIN: "",
      DATABASE_PATH: ":memory:",
      REPORT_SIGNING_KEY: String(signingKey),
    },
  },
});
