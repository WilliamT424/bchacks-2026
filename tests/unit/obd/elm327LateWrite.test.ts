// ELM327 session (PLAN.md §8.2): a write that fails late must only fail its own command, not the next one.
import { describe, it, expect } from "vitest";
import { Elm327Session } from "@/lib/obd/elm327";
import { DisconnectedError, TimeoutError } from "@/lib/obd/errors";
import type { ObdTransport } from "@/lib/obd/transport";

/** The first write hangs until `failFirstWrite()` is called; later writes answer `OK` after `replyMs`. */
class HangingFirstWrite implements ObdTransport {
  readonly kind = "mock" as const;
  readonly written: string[] = [];
  private data = new Set<(chunk: string) => void>();
  private rejectFirst: ((error: unknown) => void) | null = null;

  constructor(private replyMs: number) {}

  async connect() {}
  write(ascii: string): Promise<void> {
    this.written.push(ascii.replace(/\r$/, ""));
    if (this.written.length === 1) {
      return new Promise<void>((_, reject) => {
        this.rejectFirst = reject;
      });
    }
    setTimeout(() => {
      for (const cb of this.data) cb("OK\r\r>");
    }, this.replyMs);
    return Promise.resolve();
  }
  failFirstWrite() {
    this.rejectFirst?.(new Error("GATT operation failed"));
  }
  onData(cb: (chunk: string) => void) {
    this.data.add(cb);
    return () => this.data.delete(cb);
  }
  onDisconnect() {
    return () => {};
  }
  async disconnect() {}
  isConnected() {
    return true;
  }
}

describe("Elm327Session with a write that fails after its command timed out", () => {
  it("lets the next command finish normally", async () => {
    const transport = new HangingFirstWrite(30);
    const session = new Elm327Session(transport);
    await expect(session.send("ATE0", { timeoutMs: 20, retries: 0 })).rejects.toBeInstanceOf(TimeoutError);

    const next = session.send("ATL0", { timeoutMs: 1000, retries: 0 });
    await new Promise((resolve) => setTimeout(resolve, 5)); // ATL0 is written and waiting for its answer
    transport.failFirstWrite();

    await expect(next).resolves.toBe("OK");
    expect(transport.written).toEqual(["ATE0", "ATL0"]);
  });

  it("still fails a command whose own write fails", async () => {
    const transport = new HangingFirstWrite(30);
    const session = new Elm327Session(transport);
    const first = session.send("ATE0", { timeoutMs: 1000, retries: 0 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    transport.failFirstWrite();
    await expect(first).rejects.toBeInstanceOf(DisconnectedError);
  });
});
