// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("web app manifest (#39)", () => {
  const m = manifest();

  it("opens full screen from the home screen", () => {
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/");
    expect(m.name).toBe("Trust The Trade-in");
    expect(m.short_name?.length).toBeLessThanOrEqual(12);
    expect(m.theme_color).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("has the 192 and 512 icons Chrome needs, and they exist", () => {
    const sizes = (m.icons ?? []).map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    for (const icon of m.icons ?? []) {
      expect(fs.existsSync(path.join(process.cwd(), "public", icon.src)), icon.src).toBe(true);
    }
  });
});
