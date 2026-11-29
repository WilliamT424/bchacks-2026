// Response parsing and ISO-TP reassembly (PLAN.md §8.5, Appendix B, §20.3).
import { describe, it, expect } from "vitest";
import { parseResponse, primaryEcu, responseLines, requestParts } from "../../../src/lib/obd/parse";
import { parseFrameLine, reassemble } from "../../../src/lib/obd/isotp";
import {
  BusError,
  CarNotRespondingError,
  MalformedResponseError,
  NegativeResponseError,
  NoDataError,
  UnknownCommandError,
  BufferFullError,
  StoppedError,
} from "../../../src/lib/obd/errors";
import { answerTo, loadTranscript } from "../../helpers/transcript";

const hex = (bytes: Uint8Array | undefined) =>
  Array.from(bytes ?? [], (b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");

describe("parseFrameLine", () => {
  it("reads an 11-bit header with spaces on", () => {
    expect(parseFrameLine("7E8 06 41 00 BE 3F A8 13")).toEqual({
      header: "7E8",
      bytes: [0x06, 0x41, 0x00, 0xbe, 0x3f, 0xa8, 0x13],
    });
  });

  it("reads the same frame with spaces off (ATS0)", () => {
    expect(parseFrameLine("7E806410100076525")).toEqual(parseFrameLine("7E8 06 41 01 00 07 65 25"));
  });

  it("reads a 29-bit header with spaces on and off", () => {
    const spaced = parseFrameLine("18 DA F1 10 06 41 00 BE 3F A8 13");
    expect(spaced.header).toBe("18DAF110");
    expect(spaced.bytes).toEqual([0x06, 0x41, 0x00, 0xbe, 0x3f, 0xa8, 0x13]);
    expect(parseFrameLine("18DAF110064100BE3FA813")).toEqual(spaced);
  });

  it("rejects text that isn't a hex frame", () => {
    expect(() => parseFrameLine("7E8 06 41 0G")).toThrow(MalformedResponseError);
    expect(() => parseFrameLine("HELLO")).toThrow(MalformedResponseError);
  });
});

describe("reassemble", () => {
  it("truncates a multi-frame message to its declared length (padding dropped)", () => {
    const payloads = reassemble([
      parseFrameLine("7E8 10 08 43 03 03 01 03 00"),
      parseFrameLine("7E8 21 01 71 00 00 00 00 00"),
    ]);
    expect(hex(payloads.get("7E8"))).toBe("43 03 03 01 03 00 01 71");
  });

  it("keeps ECUs apart when their frames interleave", () => {
    const payloads = reassemble([
      parseFrameLine("7E8 10 08 43 03 03 01 03 00"),
      parseFrameLine("7E9 02 43 00"),
      parseFrameLine("7E8 21 01 71 00 00 00 00 00"),
    ]);
    expect([...payloads.keys()]).toEqual(["7E8", "7E9"]);
    expect(hex(payloads.get("7E9"))).toBe("43 00");
  });

  it("throws on a consecutive frame out of order", () => {
    expect(() =>
      reassemble([
        parseFrameLine("7E8 10 14 49 02 01 33 56 57"),
        parseFrameLine("7E8 22 4D 33 35 39 36 32 33"),
        parseFrameLine("7E8 21 44 31 37 41 4A 39 45"),
      ]),
    ).toThrow(MalformedResponseError);
  });

  it("throws on a consecutive frame without a first frame, and on a message cut short", () => {
    expect(() => reassemble([parseFrameLine("7E8 21 44 31 37 41 4A 39 45")])).toThrow(MalformedResponseError);
    expect(() =>
      reassemble([parseFrameLine("7E8 10 14 49 02 01 33 56 57"), parseFrameLine("7E8 21 44 31 37 41 4A 39 45")]),
    ).toThrow(/ended early/);
  });

  it("throws when a single frame is shorter than its length byte", () => {
    expect(() => reassemble([parseFrameLine("7E8 06 41 00 BE")])).toThrow(MalformedResponseError);
  });
});

describe("responseLines", () => {
  it("drops SEARCHING..., OK, blank lines and a BUS INIT that succeeded", () => {
    expect(responseLines("SEARCHING...\r\n\r7E8 06 41 00 BE 3F A8 13\r\r")).toEqual(["7E8 06 41 00 BE 3F A8 13"]);
    expect(responseLines("BUS INIT: ...OK\n7E8 03 41 05 7B")).toEqual(["7E8 03 41 05 7B"]);
  });

  it("drops the echoed command when echo is still on", () => {
    expect(responseLines("0105\n7E8 03 41 05 7B", "0105")).toEqual(["7E8 03 41 05 7B"]);
    expect(responseLines("01 05\r7E8 03 41 05 7B", "0105")).toEqual(["7E8 03 41 05 7B"]);
  });

  it.each([
    ["NO DATA", NoDataError],
    ["UNABLE TO CONNECT", CarNotRespondingError],
    ["CAN ERROR", BusError],
    ["BUS ERROR", BusError],
    ["BUS INIT: ...ERROR", BusError],
    ["BUFFER FULL", BufferFullError],
    ["STOPPED", StoppedError],
    ["?", UnknownCommandError],
  ])("maps %s to its typed error", (line, ErrorClass) => {
    expect(() => responseLines(`SEARCHING...\n${line}`)).toThrow(ErrorClass);
  });
});

describe("parseResponse", () => {
  it("parses every answer in the hero transcript (Appendix B.1)", () => {
    for (const { command, response } of loadTranscript("cleared-jetta.txt")) {
      if (command.startsWith("AT")) continue;
      if (response === "NO DATA") {
        expect(() => parseResponse(response, command)).toThrow(NoDataError);
        continue;
      }
      const payloads = parseResponse(response, command);
      expect([...payloads.keys()], command).toEqual(["7E8"]);
      expect(payloads.get("7E8")![0], command).toBe(parseInt(command.slice(0, 2), 16) + 0x40);
    }
  });

  it("parses every answer in the misfire and lean transcripts (Appendix B.2, B.3)", () => {
    for (const name of ["misfire-f150.txt", "lean-camry-clean-civic.txt"]) {
      for (const { command, response } of loadTranscript(name)) {
        expect(() => parseResponse(response, command), `${name} ${command}`).not.toThrow();
      }
    }
  });

  it("reassembles the hero VIN (three frames)", () => {
    const payload = parseResponse(answerTo(loadTranscript("cleared-jetta.txt"), "0902"), "0902").get("7E8");
    expect(payload?.length).toBe(20);
    expect(String.fromCharCode(...Array.from(payload!.slice(3)))).toBe("3VWD17AJ9EM359623");
  });

  it("keeps both ECUs when two answer 0100 (B.4)", () => {
    const payloads = parseResponse("7E8 06 41 00 BE 3F A8 13\n7E9 06 41 00 98 18 80 11", "0100");
    expect(hex(payloads.get("7E8"))).toBe("41 00 BE 3F A8 13");
    expect(hex(payloads.get("7E9"))).toBe("41 00 98 18 80 11");
  });

  it("throws NegativeResponseError(0x0A, 0x11) when the only ECU refuses permanent codes (B.4)", () => {
    try {
      parseResponse("7E8 03 7F 0A 11", "0A");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(NegativeResponseError);
      expect((error as NegativeResponseError).service).toBe(0x0a);
      expect((error as NegativeResponseError).nrc).toBe(0x11);
    }
  });

  it("keeps the ECUs that answered when another refuses", () => {
    const payloads = parseResponse("7E8 04 4A 01 04 20\n7E9 03 7F 0A 11", "0A");
    expect([...payloads.keys()]).toEqual(["7E8"]);
  });

  it("decodes the spaces-off hero 0101 identically (B.4)", () => {
    expect(parseResponse("7E806410100076525", "0101")).toEqual(parseResponse("7E8 06 41 01 00 07 65 25", "0101"));
  });

  it("reads a 29-bit single frame (B.4, protocol 7)", () => {
    const payloads = parseResponse("18 DA F1 10 06 41 00 BE 3F A8 13", "0100");
    expect(hex(payloads.get("18DAF110"))).toBe("41 00 BE 3F A8 13");
  });

  it("throws CarNotRespondingError when the ignition is off (B.4)", () => {
    expect(() => parseResponse("SEARCHING...\nUNABLE TO CONNECT", "0100")).toThrow(CarNotRespondingError);
  });

  it("throws NoDataError for NO DATA and for an empty answer", () => {
    expect(() => parseResponse("NO DATA", "01A6")).toThrow(NoDataError);
    expect(() => parseResponse("\r\r", "01A6")).toThrow(NoDataError);
  });

  it("ignores an answer for another PID", () => {
    expect(() => parseResponse("7E8 03 41 0D 00", "0105")).toThrow(MalformedResponseError);
  });

  it("checks the freeze-frame PID too", () => {
    const payloads = parseResponse("7E8 05 42 0C 00 1C E8", "020C00");
    expect(hex(payloads.get("7E8"))).toBe("42 0C 00 1C E8");
  });
});

describe("requestParts and primaryEcu", () => {
  it("splits requests into mode and PID", () => {
    expect(requestParts("0100")).toEqual({ mode: 0x01, pid: 0x00 });
    expect(requestParts("03")).toEqual({ mode: 0x03, pid: null });
    expect(requestParts("020C00")).toEqual({ mode: 0x02, pid: 0x0c });
  });

  it("prefers the engine ECU", () => {
    expect(primaryEcu(["7E9", "7E8"])).toBe("7E8");
    expect(primaryEcu(["18DAF118", "18DAF110"])).toBe("18DAF110");
    expect(primaryEcu(["7EA"])).toBe("7EA");
    expect(primaryEcu([])).toBeNull();
  });
});
