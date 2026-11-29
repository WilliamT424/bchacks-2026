// ELM327 session: framing, queueing, normalisation, retries and the read-only guard (PLAN.md §8.2, §8.10).
import { describe, it, expect } from "vitest";
import { Elm327Session, policyFor } from "@/lib/obd/elm327";
import {
  AdapterNotFoundError,
  BusError,
  DisconnectedError,
  ForbiddenCommandError,
  StoppedError,
  TimeoutError,
} from "@/lib/obd/errors";
import { MockTransport } from "@/lib/obd/transports/mock";
import { getScenario } from "@/lib/sim/scenarios";
import { ScriptTransport } from "../../helpers/obdFakes";

const hero = getScenario("cleared-jetta")!;

describe("Elm327Session.send", () => {
  it("collects a fragmented answer until the prompt, one character at a time", async () => {
    const transport = new ScriptTransport(() => "7E8 06 41 00 BE 3F A8 13\r\r>", 1);
    const session = new Elm327Session(transport);
    await expect(session.send("0100")).resolves.toBe("7E8 06 41 00 BE 3F A8 13");
    expect(transport.written).toEqual(["0100"]);
  });

  it("normalises line endings and removes the echo, SEARCHING... and BUS INIT lines", async () => {
    const transport = new ScriptTransport(() => "0100\r\nSEARCHING...\rBUS INIT: ...OK\r\n7E8 06 41 00 BE 3F A8 13\r\r>");
    const session = new Elm327Session(transport);
    await expect(session.send("0100")).resolves.toBe("7E8 06 41 00 BE 3F A8 13");
    expect(session.searched).toBe(true);
  });

  it("keeps a failed BUS INIT for the parser", async () => {
    const session = new Elm327Session(new ScriptTransport(() => "BUS INIT: ...ERROR\r\r>"));
    await expect(session.send("0100")).resolves.toBe("BUS INIT: ...ERROR");
  });

  it("sends one command at a time", async () => {
    const order: string[] = [];
    const transport = new ScriptTransport((command) => {
      order.push(`write ${command}`);
      return `7E8 03 41 ${command.slice(2)} 00\r\r>`;
    });
    const session = new Elm327Session(transport);
    const results = await Promise.all([session.send("0105"), session.send("010D"), session.send("0104")]);
    expect(results).toEqual(["7E8 03 41 05 00", "7E8 03 41 0D 00", "7E8 03 41 04 00"]);
    expect(order).toEqual(["write 0105", "write 010D", "write 0104"]);
  });

  it.each(["04", " 04 ", "04\r", "0400", "ATMA", "22F190", "3E00", "1001", "2E01", ""])(
    "refuses %j without writing anything",
    async (command) => {
      const transport = new ScriptTransport(() => "OK\r\r>");
      const session = new Elm327Session(transport);
      await expect(session.send(command)).rejects.toBeInstanceOf(ForbiddenCommandError);
      expect(transport.written).toEqual([]);
    },
  );

  it("times out, retrying first when the policy allows", async () => {
    const transport = new ScriptTransport(() => null);
    const session = new Elm327Session(transport);
    await expect(session.send("0105", { timeoutMs: 20, retries: 1 })).rejects.toBeInstanceOf(TimeoutError);
    expect(transport.written).toEqual(["0105", "0105"]);
  });

  it("recovers when the retry is answered", async () => {
    const transport = new ScriptTransport((_, index) => (index === 0 ? null : "7E8 03 41 05 7B\r\r>"));
    const session = new Elm327Session(transport);
    await expect(session.send("0105", { timeoutMs: 20, retries: 1 })).resolves.toBe("7E8 03 41 05 7B");
  });

  it("retries BUFFER FULL once, then gives up with BusError", async () => {
    const once = new ScriptTransport((_, index) => (index === 0 ? "BUFFER FULL\r\r>" : "7E8 03 41 05 7B\r\r>"));
    await expect(new Elm327Session(once).send("0105")).resolves.toBe("7E8 03 41 05 7B");
    const always = new ScriptTransport(() => "BUFFER FULL\r\r>");
    await expect(new Elm327Session(always).send("0105")).rejects.toBeInstanceOf(BusError);
    expect(always.written).toHaveLength(2);
  });

  it("retries STOPPED once, then throws StoppedError", async () => {
    const always = new ScriptTransport(() => "STOPPED\r\r>");
    await expect(new Elm327Session(always).send("0105")).rejects.toBeInstanceOf(StoppedError);
  });

  it("rejects the command in flight and every later one when the link drops", async () => {
    const transport = new ScriptTransport(() => null);
    const session = new Elm327Session(transport);
    const pending = session.send("0105", { timeoutMs: 1000 });
    await Promise.resolve();
    transport.drop();
    await expect(pending).rejects.toBeInstanceOf(DisconnectedError);
    await expect(session.send("010C")).rejects.toBeInstanceOf(DisconnectedError);
    expect(session.alive).toBe(false);
  });

  it("logs commands and answer lines", async () => {
    const log: string[] = [];
    const session = new Elm327Session(new ScriptTransport(() => "SEARCHING...\r7E8 03 41 05 7B\r\r>"), {
      onLog: (line) => log.push(line),
    });
    await session.send("0105");
    expect(log).toEqual([">0105", "7E8 03 41 05 7B"]);
  });
});

describe("policyFor (§8.10)", () => {
  it("matches the table", () => {
    expect(policyFor("ATZ", false)).toEqual({ timeoutMs: 3000, retries: 1 });
    expect(policyFor("ATE0", false)).toEqual({ timeoutMs: 1000, retries: 1 });
    expect(policyFor("0100", true)).toEqual({ timeoutMs: 10000, retries: 0 });
    expect(policyFor("010C", false)).toEqual({ timeoutMs: 2000, retries: 1 });
    expect(policyFor("020200", false)).toEqual({ timeoutMs: 2000, retries: 1 });
    expect(policyFor("03", false)).toEqual({ timeoutMs: 3000, retries: 1 });
    expect(policyFor("0A", false)).toEqual({ timeoutMs: 3000, retries: 1 });
    expect(policyFor("0902", false)).toEqual({ timeoutMs: 3000, retries: 1 });
  });
});

describe("Elm327Session.init", () => {
  it("sets up the mock hero adapter and returns its version", async () => {
    const transport = new MockTransport(hero, { latencyMs: [0, 0] });
    await transport.connect();
    const log: string[] = [];
    const session = new Elm327Session(transport, { onLog: (line) => log.push(line) });
    await expect(session.init()).resolves.toEqual({ version: "ELM327 v1.5" });
    expect(log.filter((line) => line.startsWith(">"))).toEqual([
      ">ATZ",
      ">ATE0",
      ">ATL0",
      ">ATS1",
      ">ATH1",
      ">ATSP0",
      ">ATAT1",
    ]);
  });

  it("reports AdapterNotFoundError when nothing answers", async () => {
    const session = new Elm327Session(new ScriptTransport(() => null), { timeoutMs: 10 });
    await expect(session.init()).rejects.toBeInstanceOf(AdapterNotFoundError);
  });

  it("reports AdapterNotFoundError when the device isn't an ELM327", async () => {
    const session = new Elm327Session(new ScriptTransport(() => "HELLO\r\r>"));
    await expect(session.init()).rejects.toThrow(/isn't an ELM327/);
  });

  it("fails when the adapter refuses headers (ATH1)", async () => {
    const transport = new ScriptTransport((command) => (command === "ATZ" ? "ELM327 v2.1\r\r>" : command === "ATH1" ? "?\r\r>" : "OK\r\r>"));
    await expect(new Elm327Session(transport).init()).rejects.toThrow(/ATH1/);
  });
});
