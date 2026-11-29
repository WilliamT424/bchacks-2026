// The mock car must print what a real adapter prints (PLAN.md §9.1, Appendix B).
import { describe, it, expect } from "vitest";
import { MockEcu, encodeDtc, toIsoTpFrames } from "@/lib/sim/mockEcu";
import { getScenario, SCENARIOS } from "@/lib/sim/scenarios";
import { decodeDtcBytes } from "@/lib/obd/dtc";
import { parseFrameLine, reassemble } from "@/lib/obd/isotp";
import { isCheckDigitValid } from "@/lib/obd/vin";
import { loadTranscript } from "../../helpers/transcript";

/** What the mock printed, without the echoed command and blank lines. */
function answer(ecu: MockEcu, command: string): string {
  return (ecu.respond(command) ?? []).filter((line) => line && line !== command).join("\n");
}

describe("MockEcu", () => {
  it("reproduces the hero transcript exactly (Appendix B.1)", () => {
    const ecu = new MockEcu(getScenario("cleared-jetta")!);
    for (const { command, response } of loadTranscript("cleared-jetta.txt")) {
      expect(answer(ecu, command), command).toBe(response);
    }
  });

  it("reproduces the misfire excerpts, both ECUs included (Appendix B.2)", () => {
    const ecu = new MockEcu(getScenario("misfire-f150")!);
    ecu.respond("0100"); // the first OBD request prints SEARCHING...
    for (const { command, response } of loadTranscript("misfire-f150.txt")) {
      expect(answer(ecu, command), command).toBe(response);
    }
  });

  it("reproduces the Camry codes and the Civic VIN and odometer (Appendix B.3)", () => {
    const camry = new MockEcu(getScenario("lean-camry")!);
    camry.respond("0100");
    expect(answer(camry, "03").split("\n")[0]).toBe("7E8 06 43 02 01 71 04 42");
    const civic = new MockEcu(getScenario("clean-civic")!);
    civic.respond("0100");
    const exchanges = loadTranscript("lean-camry-clean-civic.txt");
    for (const command of ["0902", "01A6"]) {
      expect(answer(civic, command)).toBe(exchanges.find((e) => e.command === command)!.response);
    }
  });

  it("answers NO DATA for an unsupported PID and refuses mode 0A where unsupported", () => {
    const f150 = new MockEcu(getScenario("misfire-f150")!);
    f150.respond("0100");
    expect(answer(f150, "01A6")).toBe("NO DATA");
    expect(answer(f150, "0A")).toBe("7E8 04 4A 01 03 01\n7E9 03 7F 0A 11");
  });

  it("follows ATS0 (spaces off) and echo settings", () => {
    const ecu = new MockEcu(getScenario("cleared-jetta")!);
    expect(ecu.respond("ATE0")).toEqual(["ATE0", "OK"]);
    expect(ecu.respond("ATS0")).toEqual(["OK"]);
    expect(ecu.respond("0101")).toEqual(["SEARCHING...", "7E806410100076525"]);
  });

  it("prints 29-bit headers for protocol 7", () => {
    const scenario = { ...getScenario("cleared-jetta")!, adapter: { version: "ELM327 v1.5", protocol: "7" as const, voltage: 14.1 } };
    const ecu = new MockEcu(scenario);
    ecu.respond("ATE0");
    expect(ecu.respond("0100")).toEqual(["SEARCHING...", "18 DA F1 10 06 41 00 BE 3F A8 13"]);
  });

  it("prints UNABLE TO CONNECT for the ignition-off car and nothing at all without an adapter", () => {
    expect(new MockEcu(getScenario("no-connect")!).respond("0100")).toEqual(["0100", "SEARCHING...", "UNABLE TO CONNECT"]);
    const silent = { ...getScenario("cleared-jetta")!, adapter: { version: "x", protocol: "6" as const, voltage: 12, behavior: { failInit: "NO_ADAPTER" as const } } };
    expect(new MockEcu(silent).respond("ATZ")).toBeNull();
  });
});

describe("encoding helpers", () => {
  it.each(["P0420", "P0301", "P0171", "P0442", "U0100", "C1234", "B2AFF", "P3400"])("encodeDtc(%s) round-trips", (code) => {
    const [high, low] = encodeDtc(code);
    expect(decodeDtcBytes(high, low)).toBe(code);
  });

  it.each([1, 6, 7, 8, 20, 21, 111])("ISO-TP frames for %i bytes reassemble", (length) => {
    const payload = Array.from({ length }, (_, i) => (i * 37) & 0xff);
    const frames = toIsoTpFrames(payload).map((bytes) => ({ header: "7E8", bytes }));
    expect(Array.from(reassemble(frames).get("7E8")!)).toEqual(payload);
    expect(parseFrameLine("7E8 06 41 00 BE 3F A8 13").header).toBe("7E8");
  });
});

describe("scenarios", () => {
  it("have unique ids, one hero, and VINs with valid check digits (§9.2)", () => {
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
    expect(SCENARIOS.filter((s) => s.hero).map((s) => s.id)).toEqual(["cleared-jetta"]);
    for (const s of SCENARIOS) if (s.vehicle.vin) expect(isCheckDigitValid(s.vehicle.vin), s.id).toBe(true);
  });
});
