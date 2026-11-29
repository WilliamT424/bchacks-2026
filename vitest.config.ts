import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const srcDir = fileURLToPath(new URL("./src/", import.meta.url));
// Next.js aliases `server-only` itself; outside Next (Vitest, vite-node scripts) point it at Next's empty stub.
const serverOnlyStub = fileURLToPath(
  new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url),
);

export default defineConfig({
  // Pages use JSX without importing React, as Next compiles them.
  esbuild: { jsx: "automatic" },
  resolve: {
    alias: [
      { find: /^@\//, replacement: srcDir },
      { find: /^server-only$/, replacement: serverOnlyStub },
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/unit/**/*.test.{ts,tsx}", "tests/integration/**/*.test.{ts,tsx}"],
  },
});
