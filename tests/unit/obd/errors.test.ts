// Protects the OBD error taxonomy (PLAN.md §8.2): every failure mode is a
// typed class so the UI maps it to dealer-facing copy without parsing text.
import { describe, it, expect } from "vitest";
import {
  ObdError,
  NoDataError,
  CarNotRespondingError,
  BusError,
  BufferFullError,
  StoppedError,
  UnknownCommandError,
  NegativeResponseError,
  TimeoutError,
  DisconnectedError,
  ForbiddenCommandError,
  AdapterNotFoundError,
} from "../../../src/lib/obd/errors";

describe("obd errors (PLAN.md §8.2)", () => {
  const CLASSES = [
    NoDataError,
    CarNotRespondingError,
    BusError,
    BufferFullError,
    StoppedError,
    UnknownCommandError,
    TimeoutError,
    DisconnectedError,
    ForbiddenCommandError,
    AdapterNotFoundError,
  ];

  it.each(CLASSES)("is a typed Error subclass: %p", (Cls) => {
    const error = new Cls("boom");
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(ObdError);
    expect(error.message).toBe("boom");
  });

  it("sets a stable .name per class", () => {
    expect(new NoDataError("x").name).toBe("NoDataError");
    expect(new BusError().name).toBe("BusError");
    expect(new ForbiddenCommandError("x").name).toBe("ForbiddenCommandError");
  });

  it("NegativeResponseError stores service and nrc", () => {
    const error = new NegativeResponseError(0x03, 0x31);
    expect(error.service).toBe(0x03);
    expect(error.nrc).toBe(0x31);
    expect(error).toBeInstanceOf(ObdError);
    expect(error.message).toMatch(/negative response/i);
  });

  it("provides dealer-facing default copy from §8.2", () => {
    expect(new CarNotRespondingError().message).toMatch(/ignition/i);
    expect(new BusError().message).toMatch(/re-seat/i);
    expect(new TimeoutError().message).toMatch(/stopped responding/i);
    expect(new DisconnectedError().message).toMatch(/bluetooth/i);
  });
});