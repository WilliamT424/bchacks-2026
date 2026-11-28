import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession } from "../../../src/lib/obd/session";
import type { OBDResponse, OBDTransport } from "../../../src/lib/obd/types";
import { DEFAULT_COMMAND_TIMEOUT_MS } from "../../../src/lib/obd/types";
import { OBDAbortedError, OBDTimeoutError } from "../../../src/lib/obd/errors";

/** In-memory transport for tests: scripted responses, recorded commands. */
class FakeTransport implements OBDTransport {
  readonly id = "fake-adapter";
  readonly sent: string[] = [];
  private handlers: Array<(command: string) => Promise<OBDResponse>>;
  closed = false;

  constructor(handlers?: Array<(command: string) => Promise<OBDResponse>>) {
    this.handlers = handlers ?? [() => Promise.resolve({ data: "OK" })];
  }

  send(command: string): Promise<OBDResponse> {
    this.sent.push(command);
    const handler = this.handlers[this.sent.length - 1] ?? this.handlers[0];
    return handler(command);
  }

  close(): void {
    this.closed = true;
  }
}

const ok = (data: string): OBDResponse => ({ data });

describe("createSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("forwards commands to the transport and resolves with its response", async () => {
    const transport = new FakeTransport([() => Promise.resolve(ok("42 0C"))]);
    const session = createSession(transport);

    await expect(session.send("01 0C")).resolves.toEqual({ data: "42 0C" });
    expect(transport.sent).toEqual(["01 0C"]);
    session.close();
  });

  it("serializes commands in the order they were queued", async () => {
    const order: string[] = [];
    let releaseFirst!: (value: OBDResponse) => void;
    const first = new Promise<OBDResponse>((resolve) => {
      releaseFirst = resolve;
    });
    const transport = new FakeTransport([
      () => first,
      () => {
        order.push("second");
        return Promise.resolve(ok("B"));
      },
      () => {
        order.push("third");
        return Promise.resolve(ok("C"));
      },
    ]);
    const session = createSession(transport);

    // Queue three commands while the first is still pending.
    const p1 = session.send("A");
    const p2 = session.send("B");
    const p3 = session.send("C");
    expect(transport.sent).toEqual(["A"]); // only "A" reached the transport

    releaseFirst(ok("A"));
    await Promise.all([p1, p2, p3]);

    expect(order).toEqual(["second", "third"]);
    expect(transport.sent).toEqual(["A", "B", "C"]);
    session.close();
  });

  it("rejects with OBDTimeoutError when the transport does not answer in time", async () => {
    const never = new Promise<OBDResponse>(() => {}); // never settles
    const transport = new FakeTransport([() => never]);
    const session = createSession(transport, { timeoutMs: 100 });

    const pending = session.send("01 0C");
    await vi.advanceTimersByTimeAsync(99);
    // Still pending just before the deadline.
    let settledEarly = false;
    void pending.then(() => (settledEarly = true), () => (settledEarly = true));
    await Promise.resolve();
    expect(settledEarly).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await expect(pending).rejects.toBeInstanceOf(OBDTimeoutError);
    session.close();
  });

  it("rejects with OBDAbortedError when a command is aborted", async () => {
    const never = new Promise<OBDResponse>(() => {}); // never settles
    const transport = new FakeTransport([() => never]);
    const session = createSession(transport, { timeoutMs: 10_000 });

    const controller = new AbortController();
    const pending = session.send("01 0C", { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(OBDAbortedError);
    session.close();
  });

  it("uses the per-command timeout when provided, not the default", async () => {
    const never = new Promise<OBDResponse>(() => {}); // never settles
    const transport = new FakeTransport([() => never]);
    const session = createSession(transport, { timeoutMs: DEFAULT_COMMAND_TIMEOUT_MS });

    const pending = session.send("01 0C", { timeoutMs: 50 });
    await vi.advanceTimersByTimeAsync(DEFAULT_COMMAND_TIMEOUT_MS); // default would not have fired yet
    let settledEarly = false;
    void pending.then(() => (settledEarly = true), () => (settledEarly = true));
    await Promise.resolve();
    expect(settledEarly).toBe(false);

    await vi.advanceTimersByTimeAsync(50 - DEFAULT_COMMAND_TIMEOUT_MS + 1); // past the per-command deadline
    await expect(pending).rejects.toBeInstanceOf(OBDTimeoutError);
    session.close();
  });

  it("releases the queue after a timeout so later commands still run", async () => {
    const never = new Promise<OBDResponse>(() => {}); // never settles
    let secondRan = false;
    const transport = new FakeTransport([
      () => never,
      () => {
        secondRan = true;
        return Promise.resolve(ok("B"));
      },
    ]);
    const session = createSession(transport, { timeoutMs: 100 });

    const p1 = session.send("A");
    void p1.catch(() => {}); // expected to reject with OBDTimeoutError
    await vi.advanceTimersByTimeAsync(100);
    expect(secondRan).toBe(false); // "B" must not start while "A" is pending

    const p2 = session.send("B");
    await expect(p2).resolves.toEqual(ok("B"));
    await expect(p1).rejects.toBeInstanceOf(OBDTimeoutError);
    expect(transport.sent).toEqual(["A", "B"]);
    session.close();
  });

  it("releases the queue after an abort so later commands still run", async () => {
    const never = new Promise<OBDResponse>(() => {}); // never settles
    let secondRan = false;
    const transport = new FakeTransport([
      () => never,
      () => {
        secondRan = true;
        return Promise.resolve(ok("B"));
      },
    ]);
    const session = createSession(transport, { timeoutMs: 10_000 });

    const controller = new AbortController();
    const p1 = session.send("A", { signal: controller.signal });
    void p1.catch(() => {}); // expected to reject with OBDAbortedError
    controller.abort();
    await Promise.resolve();
    expect(secondRan).toBe(false);

    const p2 = session.send("B");
    await expect(p2).resolves.toEqual(ok("B"));
    await expect(p1).rejects.toBeInstanceOf(OBDAbortedError);
    expect(transport.sent).toEqual(["A", "B"]);
    session.close();
  });

  it("releases the queue when a transport error occurs, and later commands still run", async () => {
    const boom = new Error("adapter disconnected");
    let secondRan = false;
    const transport = new FakeTransport([
      () => Promise.reject(boom),
      () => {
        secondRan = true;
        return Promise.resolve(ok("B"));
      },
    ]);
    const session = createSession(transport, { timeoutMs: 10_000 });

    const p1 = session.send("A");
    void p1.catch(() => {}); // expected to reject with the transport error
    await Promise.resolve();
    expect(secondRan).toBe(false);

    const p2 = session.send("B");
    await expect(p2).resolves.toEqual(ok("B"));
    await expect(p1).rejects.toBe(boom);
    expect(transport.sent).toEqual(["A", "B"]);
    session.close();
  });

  it("close() rejects pending commands with OBDAbortedError and stops accepting new ones", async () => {
    const never = new Promise<OBDResponse>(() => {}); // never settles
    const transport = new FakeTransport([() => never]);
    const session = createSession(transport, { timeoutMs: 10_000 });

    const pending = session.send("A");
    void pending.catch(() => {}); // expected to reject with OBDAbortedError
    expect(transport.sent).toEqual(["A"]);

    session.close();
    await expect(pending).rejects.toBeInstanceOf(OBDAbortedError);
    expect(() => session.send("B")).toThrow(/closed/);
  });

  it("close() is idempotent and calls transport.close() exactly once", async () => {
    const closeSpy = vi.fn();
    const transport: OBDTransport = {
      id: "spy-adapter",
      send: (command) => Promise.resolve(ok(command)),
      close: closeSpy,
    };
    const session = createSession(transport);

    session.close();
    session.close();
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it("rejects with OBDAbortedError when the transport's signal aborts", async () => {
    const never = new Promise<OBDResponse>(() => {}); // never settles
    const controller = new AbortController();
    const transport: OBDTransport = {
      id: "signal-adapter",
      send: (command) => Promise.resolve(ok(command)),
      close: vi.fn(),
    };
    void never; // keep the type import used even though this adapter answers fast

    const session = createSession(transport, { signal: controller.signal });
    const pending = session.send("A");
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(OBDAbortedError);
  });
});
});
