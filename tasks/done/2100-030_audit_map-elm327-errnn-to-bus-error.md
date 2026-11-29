# Map the ELM327's numbered errors (ERR94, ERR98 …) to BusError
Size: S

## Why
PLAN.md §8.2. Cheap ELM327 clones print numbered internal errors such as `ERR94` (CAN bus fault) or `ERR98`.
`errorForLine` in `src/lib/obd/parse.ts` only knows lines that contain the word `ERROR`, so `ERR94` is treated as a
data line and the user sees "malformed response" instead of the bus-error message the error catalog has for it.

## Read first
- `src/lib/obd/parse.ts`: the `errorForLine` function only.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- **Do not list, search or explore directories**: Cline stops a run that repeats the same command. Open only the
  files this task names.
- Make the change first, then run `npm run check` once and fix what it reports.

## What to change
In `errorForLine` in `src/lib/obd/parse.ts`, change exactly this line:

```ts
  if (text.includes("ERROR") || text === "BUS BUSY") return new BusError();
```

to:

```ts
  if (text.includes("ERROR") || text === "BUS BUSY" || /^ERR\d{2}$/.test(text)) return new BusError();
```

Nothing else changes. (`text` is already trimmed and upper-cased above it.)

## Fixed file `tests/unit/obd/adapterErrors.test.ts`
```ts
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
```

## Done when
- `npm run check` passes, including the fixed test above (already written for you; don't edit it).
- The only file you change is `src/lib/obd/parse.ts`.

## Claimed
By `desktop` at 2026-11-29 00:04.

## Result
Merged from `task/2100-030_audit_map-elm327-errnn-to-bus-error_000431` by `desktop`.
