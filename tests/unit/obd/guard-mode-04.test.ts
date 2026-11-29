// PLAN.md §5: OBD is read-only and mode 04 (clear codes) must be impossible,
// with a test. This file proves the guard rejects every form of mode 04.
import { describe, it, expect } from "vitest";
import { isAllowedCommand, assertAllowedCommand } from "../../../src/lib/obd/guard";
import { ForbiddenCommandError } from "../../../src/lib/obd/errors";

describe("obd guard: mode 04 (clear codes) must be impossible", () => {
  it("rejects bare mode 04 via isAllowedCommand", () => {
    expect(isAllowedCommand("04")).toBe(false);
  });

  it("rejects every variant of mode 04", () => {
    const variants = ["04", " 04 ", "\t04\n", "04\r", "0400", "04FF", "04 42", "040000"];
    for (const command of variants) {
      expect(isAllowedCommand(command), `expected ${JSON.stringify(command)} to be rejected`).toBe(false);
    }
  });

  it("throws ForbiddenCommandError when mode 04 is asserted", () => {
    expect(() => assertAllowedCommand("04")).toThrow(ForbiddenCommandError);
    expect(() => assertAllowedCommand("0400")).toThrow(ForbiddenCommandError);
  });
});
