// ISO-TP (PLAN.md §8.5): one module's broken answer must not throw away the other modules' good answers.
import { describe, it, expect } from "vitest";
import { parseFrameLine, reassemble } from "@/lib/obd/isotp";
import { MalformedResponseError } from "@/lib/obd/errors";
import { parseResponse } from "@/lib/obd/parse";

const hex = (bytes: Uint8Array | undefined) =>
  bytes ? [...bytes].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ") : "missing";
const frames = (...lines: string[]) => lines.map(parseFrameLine);

describe("reassemble with one broken module", () => {
  it("keeps the engine's answer when the transmission's multi-frame answer ends early", () => {
    const payloads = reassemble(frames("7E8 04 43 01 04 20", "7E9 10 0A 43 04 01 01 02 02"));
    expect([...payloads.keys()]).toEqual(["7E8"]);
    expect(hex(payloads.get("7E8"))).toBe("43 01 04 20");
  });

  it("keeps the good module when another sends frames out of order", () => {
    const payloads = reassemble(
      frames("7E9 10 0A 43 04 01 01 02 02", "7E8 04 43 01 04 20", "7E9 22 03 03 04 04 00 00 00"),
    );
    expect([...payloads.keys()]).toEqual(["7E8"]);
  });

  it("keeps the good module when another sends a consecutive frame with no first frame", () => {
    const payloads = reassemble(frames("7E9 21 03 03 04 04 00 00 00", "7E8 04 43 01 04 20"));
    expect([...payloads.keys()]).toEqual(["7E8"]);
  });

  it("keeps the good module when another's single frame is shorter than its length byte", () => {
    const payloads = reassemble(frames("7E8 04 43 01 04 20", "7E9 06 43 01"));
    expect([...payloads.keys()]).toEqual(["7E8"]);
  });

  it("ignores later frames from a module once its answer is broken", () => {
    const payloads = reassemble(
      frames("7E9 10 0A 43 04 01 01 02 02", "7E9 22 03 03 04 04 00 00 00", "7E9 21 03 03 04 04 00 00 00", "7E8 02 43 00"),
    );
    expect([...payloads.keys()]).toEqual(["7E8"]);
  });

  it("still throws when no module gave a complete answer", () => {
    expect(() => reassemble(frames("7E8 10 0A 43 04 01 01 02 02", "7E9 06 43 01"))).toThrow(MalformedResponseError);
  });

  it("lets parseResponse return the engine's trouble code", () => {
    const payloads = parseResponse("7E8 04 43 01 04 20\r7E9 10 0A 43 04 01 01 02 02", "03");
    expect(hex(payloads.get("7E8"))).toBe("43 01 04 20");
    expect(payloads.has("7E9")).toBe(false);
  });
});
