// Protects the read-only OBD allowlist (PLAN.md §8.3): only whitelisted
// commands may reach the adapter, and mode 04 (clear codes) must be impossible.
import { describe, it, expect } from "vitest";
import { isAllowedCommand, assertAllowedCommand } from "../../../src/lib/obd/guard";
import { ForbiddenCommandError } from "../../../src/lib/obd/errors";

const ALLOWED = [
  // AT commands
  "ATZ",
  "ATE0",
  "ATL0",
  "ATS1",
  "ATS0",
  "ATH1",
  "ATH0",
  "ATSP0",
  "ATAT1",
  "ATAT2",
  "ATDPN",
  "ATDP",
  "ATRV",
  "ATI",
  "AT@1",
  "ATCAF1",
  "ATST01",
  "ATSTFF",
  // Mode 01: single current PID
  "0100",
  "0142",
  "01FE",
  // Mode 02: freeze frame #0
  "020000",
  "024200",
  "02FE00",
  // DTC modes
  "03",
  "07",
  "0A",
  // Mode 09: supported info / VIN / ECU name
  "0900",
  "0902",
  "090A",
];

// Every forbidden example from §8.3, verbatim, plus a couple of concrete
// variants of the `ATPP...` / `2E...` placeholders.
const FORBIDDEN = [
  "04",
  " 04 ",
  "04\r",
  "0400",
  "ATMA",
  "ATPP...",
  "ATPP1",
  "22F190",
  "3E00",
  "1001",
  "2E...",
  "2E01",
  "",
];

describe("obd guard: allowlist (PLAN.md §8.3)", () => {
  it("accepts every allowlisted command", () => {
    for (const command of ALLOWED) {
      expect(isAllowedCommand(command), `expected ${command} to be allowed`).toBe(true);
      expect(() => assertAllowedCommand(command), `expected ${command} to pass the guard`).not.toThrow();
    }
  });

  it("matches case-insensitively and trims whitespace", () => {
    expect(isAllowedCommand("atz")).toBe(true);
    expect(isAllowedCommand("  ATZ  ")).toBe(true);
    expect(isAllowedCommand("\tatst01\n")).toBe(true);
    expect(isAllowedCommand("0a")).toBe(true);
    expect(isAllowedCommand("090a")).toBe(true);
  });

  it("rejects every forbidden example from §8.3", () => {
    for (const command of FORBIDDEN) {
      expect(isAllowedCommand(command), `expected ${JSON.stringify(command)} to be rejected`).toBe(
        false,
      );
      expect(() => assertAllowedCommand(command)).toThrow(ForbiddenCommandError);
    }
  });

  it("rejects mode 04 (clear codes) in every form", () => {
    for (const command of ["04", " 04 ", "04\r", "0400", "04FF", "04 42", "040000"]) {
      expect(isAllowedCommand(command), `expected ${JSON.stringify(command)} to be rejected`).toBe(
        false,
      );
      expect(() => assertAllowedCommand(command)).toThrow(ForbiddenCommandError);
    }
  });

  it("fuzz: 1,000 random hex strings, none starting with 04 pass", () => {
    const HEX = "0123456789ABCDEF";
    const randomHex = (length: number) =>
      Array.from({ length }, () => HEX[Math.floor(Math.random() * 16)]).join("");

    const samples: string[] = [];
    for (let i = 0; i < 1000; i++) {
      samples.push(randomHex(2 + Math.floor(Math.random() * 7)));
    }
    // Guarantee the assertion below is non-vacuous: explicit 04-prefixed cases.
    for (const suffix of ["", "00", "12", "AB", "FF", "4242"]) {
      samples.push("04" + suffix);
    }

    const zeroFour = samples.filter((s) => s.toLowerCase().startsWith("04"));
    expect(zeroFour.length, "fuzz must include at least one 04-prefixed string").toBeGreaterThan(0);
    for (const sample of zeroFour) {
      expect(isAllowedCommand(sample), `expected 04-prefixed ${sample} to be rejected`).toBe(false);
      expect(() => assertAllowedCommand(sample)).toThrow(ForbiddenCommandError);
    }
  });
});