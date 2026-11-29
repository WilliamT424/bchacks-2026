# A late write failure must only fail its own command
Size: S

## Why
PLAN.md §8.2 and §8.10. In `Elm327Session.exchange` (`src/lib/obd/elm327.ts`), the `.catch` on
`transport.write(...)` rejects whatever command is waiting *at that moment* (`this.waiter`). Over Bluetooth a write
can hang past its command's timeout and fail later, while the next command is already waiting. That next command then
fails with `DisconnectedError` and the whole scan stops as "disconnected", although the link is fine.

## Read first
- `src/lib/obd/elm327.ts`: the `exchange` method only (about 25 lines).

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- **Do not list, search or explore directories**: Cline stops a run that repeats the same command. Open only the
  files this task names.
- Make the change first, then run `npm run check` once and fix what it reports.

## What to change
In `exchange` in `src/lib/obd/elm327.ts`, replace this block:

```ts
      this.waiter = {
        resolve: (text) => {
          clearTimeout(timer);
          resolve(this.normalize(cmd, text));
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      this.log(`>${cmd}`);
      this.transport.write(`${cmd}\r`).catch((error: unknown) => {
        const waiter = this.waiter;
        this.waiter = null;
        waiter?.reject(error instanceof ObdError ? error : new DisconnectedError());
      });
```

with:

```ts
      const waiter: Waiter = {
        resolve: (text) => {
          clearTimeout(timer);
          resolve(this.normalize(cmd, text));
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      this.waiter = waiter;
      this.log(`>${cmd}`);
      this.transport.write(`${cmd}\r`).catch((error: unknown) => {
        if (this.waiter !== waiter) return; // this command already timed out; a later one is waiting
        this.waiter = null;
        waiter.reject(error instanceof ObdError ? error : new DisconnectedError());
      });
```

`Waiter` is the interface already declared near the top of the file. Change nothing else.

## Fixed file `tests/unit/obd/elm327LateWrite.test.ts`
```ts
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
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it) and the existing
  `tests/unit/obd/elm327.test.ts`.
- The only file you change is `src/lib/obd/elm327.ts`.

## Claimed
By `desktop` at 2026-11-29 00:06.

## Result
Merged from `task/2100-040_audit_elm327-late-write-failure_000608` by `desktop`.
