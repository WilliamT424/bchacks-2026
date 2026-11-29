// Adapter error lines (PLAN.md §8.2): the ELM327's numbered internal errors are bus errors, not data.
import { describe, it, expect } from "vitest";
import { errorForLine, parseResponse } from "@/lib/obd/parse";
import { BusError, MalformedResponseError, NoDataError } from "@/lib/obd/errors";

describe("errorForLine for numbered ELM327 errors", () => {
  it("maps ERR94, ERR98 and the other ERRnn lines to BusError", () => {
    for (const line of ["ERR94", "ERR98", "ERR71", "err94", " ERR94 "]) {
      expect(errorForLine(line), line).toBeInstanceOf(BusError);
    }
  });

  it("keeps the existing mappings", () => {
    expect(errorForLine("NO DATA")).toBeInstanceOf(NoDataError);
    expect(errorForLine("CAN ERROR")).toBeInstanceOf(BusError);
    expect(errorForLine("<RX ERROR")).toBeInstanceOf(BusError);
    expect(errorForLine("BUS BUSY")).toBeInstanceOf(BusError);
  });

  it("does not treat hex data that happens to start with E as an error", () => {
    expect(errorForLine("7E8 06 41 00 BE 3F A8 13")).toBeNull();
    expect(errorForLine("ERR")).toBeNull();
    expect(errorForLine("ERRAB")).toBeNull();
  });

  it("makes parseResponse throw BusError instead of MalformedResponseError", () => {
    expect(() => parseResponse("ERR94", "0100")).toThrow(BusError);
    expect(() => parseResponse("ERR94", "0100")).not.toThrow(MalformedResponseError);
  });
});
