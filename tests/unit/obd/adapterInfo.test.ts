// Parsing the adapter's answers to ATZ, ATDPN and ATRV (PLAN.md §8.4).
import { describe, it, expect } from "vitest";
import { parseElmVersion, parseProtocol, parseVoltage } from "../../../src/lib/obd/adapterInfo";

describe("parseElmVersion", () => {
  it("finds the version banner", () => {
    expect(parseElmVersion("ELM327 v1.5")).toBe("ELM327 v1.5");
    expect(parseElmVersion("\n\nELM327 v2.1\n")).toBe("ELM327 v2.1");
    expect(parseElmVersion("elm327 v1.4b")).toBe("elm327 v1.4");
    expect(parseElmVersion("ELM327")).toBe("ELM327");
  });

  it("returns null when there is no ELM327 banner", () => {
    expect(parseElmVersion("OK")).toBeNull();
    expect(parseElmVersion("")).toBeNull();
    expect(parseElmVersion("?")).toBeNull();
  });
});

describe("parseProtocol", () => {
  it("reads an automatically chosen CAN protocol", () => {
    expect(parseProtocol("A6")).toEqual({
      id: "6",
      auto: true,
      label: "ISO 15765-4 CAN (11 bit ID, 500 kbaud)",
      supported: true,
      headerBits: 11,
    });
  });

  it("reads a fixed protocol and trims and uppercases the input", () => {
    expect(parseProtocol(" 7\n")).toEqual({
      id: "7",
      auto: false,
      label: "ISO 15765-4 CAN (29 bit ID, 500 kbaud)",
      supported: true,
      headerBits: 29,
    });
    expect(parseProtocol("a8")?.headerBits).toBe(11);
    expect(parseProtocol("A9")?.headerBits).toBe(29);
  });

  it("marks older protocols as not supported", () => {
    expect(parseProtocol("A3")).toEqual({
      id: "3",
      auto: true,
      label: "ISO 9141-2 (5 baud init)",
      supported: false,
      headerBits: null,
    });
    expect(parseProtocol("1")?.label).toBe("SAE J1850 PWM (41.6 kbaud)");
    expect(parseProtocol("2")?.label).toBe("SAE J1850 VPW (10.4 kbaud)");
    expect(parseProtocol("4")?.label).toBe("ISO 14230-4 KWP (5 baud init)");
    expect(parseProtocol("5")?.label).toBe("ISO 14230-4 KWP (fast init)");
  });

  it("treats a single A as protocol A, not as automatic", () => {
    expect(parseProtocol("A")).toEqual({
      id: "A",
      auto: false,
      label: "SAE J1939 CAN (29 bit ID, 250 kbaud)",
      supported: false,
      headerBits: null,
    });
  });

  it("returns null for anything it can't read", () => {
    expect(parseProtocol("")).toBeNull();
    expect(parseProtocol("?")).toBeNull();
    expect(parseProtocol("A0")).toBeNull();
    expect(parseProtocol("AZ")).toBeNull();
    expect(parseProtocol("ABC")).toBeNull();
  });
});

describe("parseVoltage", () => {
  it("reads ATRV answers", () => {
    expect(parseVoltage("14.1V")).toBe(14.1);
    expect(parseVoltage(" 12.6v\n")).toBe(12.6);
    expect(parseVoltage("12V")).toBe(12);
    expect(parseVoltage("12.6 V")).toBe(12.6);
  });

  it("returns null for anything else", () => {
    expect(parseVoltage("?")).toBeNull();
    expect(parseVoltage("")).toBeNull();
    expect(parseVoltage("V")).toBeNull();
    expect(parseVoltage("OK")).toBeNull();
    expect(parseVoltage("123.4V")).toBeNull();
  });
});
