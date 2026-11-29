# Keep the other modules' answers when one module's ISO-TP message is broken
Size: S

## Why
PLAN.md §8.5. When several modules answer one request (engine 7E8, transmission 7E9), `reassemble` in
`src/lib/obd/isotp.ts` throws for the whole command if any one module's frames are broken. A transmission that cuts
its multi-frame answer short then throws away the engine's P0420. `parseResponse` already throws when no module gives a
valid answer, so `reassemble` only needs to drop the broken module and keep the rest.

## Read first
- `src/lib/obd/isotp.ts`: the `reassemble` function only. Don't change `parseFrameLine`.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- **Do not list, search or explore directories**: Cline stops a run that repeats the same command. Open only the
  files this task names.
- Make the change first, then run `npm run check` once and fix what it reports.

## What to change
Rewrite `reassemble` in `src/lib/obd/isotp.ts` (same signature, same return order) so that a problem with one
module's frames marks only that module (header) as broken:

1. Keep a `broken = new Map<string, MalformedResponseError>()`. Each place that `throw`s today instead calls a small
   helper `fail(header, message)` that stores `new MalformedResponseError(message)` in `broken`, deletes the header
   from `pending` and `done`, and then the loop `continue`s. Keep every message text as it is now.
   The cases are: a single frame shorter than its length byte, a first frame with no length byte, a consecutive frame
   without a first frame, a consecutive frame out of order, an unknown frame type, and (after the loop) a message that
   ended early.
2. At the top of the loop, after recording the header in `order`, skip every frame from a header already in `broken`.
3. At the end, build the result map as now. If it is empty and `broken` has an entry, throw the first stored error.
   Otherwise return the map (broken modules are simply missing from it).
4. Update the doc comment above the function to say a broken module is dropped, and the function only throws when no
   module gave a complete answer.

The existing tests in `tests/unit/obd/parse.test.ts` must still pass unchanged: they each have one module, so they
still throw.

## Fixed file `tests/unit/obd/isotpPartial.test.ts`
```ts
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
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it) and the existing
  `tests/unit/obd/parse.test.ts`.
- The only file you change is `src/lib/obd/isotp.ts`.

## Claimed
By `desktop` at 2026-11-29 00:02.

## Result
Merged from `task/2100-020_audit_isotp-keep-good-modules_000238` by `desktop`.
