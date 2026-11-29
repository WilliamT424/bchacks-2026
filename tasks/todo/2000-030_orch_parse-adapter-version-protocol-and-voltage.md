# Parse the adapter's version, protocol and voltage
Size: S

## Why
PLAN.md §8.4. During setup the app sends `ATZ`, `ATDPN` and `ATRV`. Their answers give the adapter version, the car's
protocol and the battery voltage, which the scan report shows.

## Read first
Only the fixed test file below. You don't need PLAN.md.

## What to change
Create `src/lib/obd/adapterInfo.ts` exporting three pure functions (no imports, no React, DOM or Node APIs):

```ts
export type ProtocolInfo = { id: string; auto: boolean; label: string; supported: boolean; headerBits: 11 | 29 | null };
export function parseElmVersion(raw: string): string | null;
export function parseProtocol(raw: string): ProtocolInfo | null;
export function parseVoltage(raw: string): number | null;
```

- `parseElmVersion`: return the first match of `/ELM327(?:\s+v\d+(?:\.\d+)*)?/i`, or `null`.
- `parseProtocol`: trim and uppercase. If the text is 2 characters and starts with `A`, it is automatic
  (`auto: true`) and the protocol id is the second character; otherwise the whole text is the id. The id must be one
  character with a label in this table, else return `null`:

  | id | label |
  |---|---|
  | 1 | SAE J1850 PWM (41.6 kbaud) |
  | 2 | SAE J1850 VPW (10.4 kbaud) |
  | 3 | ISO 9141-2 (5 baud init) |
  | 4 | ISO 14230-4 KWP (5 baud init) |
  | 5 | ISO 14230-4 KWP (fast init) |
  | 6 | ISO 15765-4 CAN (11 bit ID, 500 kbaud) |
  | 7 | ISO 15765-4 CAN (29 bit ID, 500 kbaud) |
  | 8 | ISO 15765-4 CAN (11 bit ID, 250 kbaud) |
  | 9 | ISO 15765-4 CAN (29 bit ID, 250 kbaud) |
  | A | SAE J1939 CAN (29 bit ID, 250 kbaud) |
  | B | USER1 CAN (11 bit ID, 125 kbaud) |
  | C | USER2 CAN (11 bit ID, 50 kbaud) |

  `supported` is true only for ids 6, 7, 8 and 9. `headerBits` is 11 for 6 and 8, 29 for 7 and 9, otherwise `null`.
- `parseVoltage`: trim; match `/^(\d{1,2}(?:\.\d+)?)\s*V$/i` and return the number, else `null`.

## Fixed file `tests/unit/obd/adapterInfo.test.ts`
```ts
// Parsing the adapter's answers to ATZ, ATDPN and ATRV (PLAN.md §8.4).
import { describe, it, expect } from "vitest";
import { parseElmVersion, parseProtocol, parseVoltage } from "../../../src/lib/obd/adapterInfo";

describe("parseElmVersion", () => {
  it("finds the version banner", () => {
    expect(parseElmVersion("ELM327 v1.5")).toBe("ELM327 v1.5");
    expect(parseElmVersion("\n\nELM327 v2.1\n")).toBe("ELM327 v2.1");
    expect(parseElmVersion("elm327 v1.4b")).toBe("elm327 v1.4");
    expect(parseElmVersion("ELM327")).toBe("ELM327");
  });

  it("returns null when there is no ELM327 banner", () => {
    expect(parseElmVersion("OK")).toBeNull();
    expect(parseElmVersion("")).toBeNull();
    expect(parseElmVersion("?")).toBeNull();
  });
});

describe("parseProtocol", () => {
  it("reads an automatically chosen CAN protocol", () => {
    expect(parseProtocol("A6")).toEqual({
      id: "6",
      auto: true,
      label: "ISO 15765-4 CAN (11 bit ID, 500 kbaud)",
      supported: true,
      headerBits: 11,
    });
  });

  it("reads a fixed protocol and trims and uppercases the input", () => {
    expect(parseProtocol(" 7\n")).toEqual({
      id: "7",
      auto: false,
      label: "ISO 15765-4 CAN (29 bit ID, 500 kbaud)",
      supported: true,
      headerBits: 29,
    });
    expect(parseProtocol("a8")?.headerBits).toBe(11);
    expect(parseProtocol("A9")?.headerBits).toBe(29);
  });

  it("marks older protocols as not supported", () => {
    expect(parseProtocol("A3")).toEqual({
      id: "3",
      auto: true,
      label: "ISO 9141-2 (5 baud init)",
      supported: false,
      headerBits: null,
    });
    expect(parseProtocol("1")?.label).toBe("SAE J1850 PWM (41.6 kbaud)");
    expect(parseProtocol("2")?.label).toBe("SAE J1850 VPW (10.4 kbaud)");
    expect(parseProtocol("4")?.label).toBe("ISO 14230-4 KWP (5 baud init)");
    expect(parseProtocol("5")?.label).toBe("ISO 14230-4 KWP (fast init)");
  });

  it("treats a single A as protocol A, not as automatic", () => {
    expect(parseProtocol("A")).toEqual({
      id: "A",
      auto: false,
      label: "SAE J1939 CAN (29 bit ID, 250 kbaud)",
      supported: false,
      headerBits: null,
    });
  });

  it("returns null for anything it can't read", () => {
    expect(parseProtocol("")).toBeNull();
    expect(parseProtocol("?")).toBeNull();
    expect(parseProtocol("A0")).toBeNull();
    expect(parseProtocol("AZ")).toBeNull();
    expect(parseProtocol("ABC")).toBeNull();
  });
});

describe("parseVoltage", () => {
  it("reads ATRV answers", () => {
    expect(parseVoltage("14.1V")).toBe(14.1);
    expect(parseVoltage(" 12.6v\n")).toBe(12.6);
    expect(parseVoltage("12V")).toBe(12);
    expect(parseVoltage("12.6 V")).toBe(12.6);
  });

  it("returns null for anything else", () => {
    expect(parseVoltage("?")).toBeNull();
    expect(parseVoltage("")).toBeNull();
    expect(parseVoltage("V")).toBeNull();
    expect(parseVoltage("OK")).toBeNull();
    expect(parseVoltage("123.4V")).toBeNull();
  });
});
```

## Done when
- `npm run check` passes, including the fixed test file above (already written for you; don't edit it).
- The only new file you write is `src/lib/obd/adapterInfo.ts`.
