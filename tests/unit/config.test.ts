import { describe, it, expect } from "vitest";

describe("config", () => {
  it("parses valid environment variables", async () => {
    const mod = await import("../../src/lib/config");
    expect(mod.config).toBeDefined();
    expect(typeof mod.config.LABOR_RATE).toBe("number");
    expect(typeof mod.config.UNITS).toBe("string");
  });

  it("has sensible defaults", async () => {
    const mod = await import("../../src/lib/config");
    expect(mod.config.AI_MODE).toBe("mock");
    expect(mod.config.NET_MODE).toBe("mock");
    expect(mod.config.LABOR_RATE).toBe(150);
    expect(mod.config.UNITS).toBe("imperial");
    expect(mod.config.CURRENCY).toBe("USD");
  });

  it("fails fast on invalid enum values", async () => {
    const original = process.env.AI_MODE;
    process.env.AI_MODE = "invalid";
    try {
      // Re-import to trigger re-parse (module cache cleared by vitest)
      expect(() => import("../../src/lib/config")).rejects.toThrow("Invalid environment configuration");
    } finally {
      process.env.AI_MODE = original;
    }
  });

  it("coerces numeric strings", async () => {
    const mod = await import("../../src/lib/config");
    expect(mod.config.PARTS_MAX_SEARCHES_PER_NEED).toBe(4);
    expect(typeof mod.config.PARTS_MAX_SEARCHES_PER_NEED).toBe("number");
  });
});