// Smoke test: verifies the test runner and setup work.

import { describe, it, expect } from "vitest";

describe("test infrastructure", () => {
  it("runs a basic assertion", () => {
    expect(1 + 1).toBe(2);
  });

  it("blocks unmocked network calls", async () => {
    await expect(fetch("https://example.com")).rejects.toMatchObject({ name: "UnmockedNetworkError" });
  });

  it("forces mock modes in env", () => {
    expect(process.env.AI_MODE).toBe("mock");
    expect(process.env.NET_MODE).toBe("mock");
  });
});
