// @vitest-environment node
// Protects the parts order (grouping, totals, overrides) and the CSV export (PLAN.md §18): exact header
// order, RFC 4180 escaping of commas, quotes and newlines, and the UTF-8 BOM.

import { beforeAll, describe, expect, it } from "vitest";
import heroFixture from "@/lib/ai/fixtures/diagnosis/cleared-jetta.json";
import type { Diagnosis } from "@/lib/ai/schemas";
import { openDb } from "@/lib/db/client";
import { CSV_COLUMNS, csvField, orderToCsv } from "@/lib/order/csv";
import { buildOrder, UNPRICED, type Order } from "@/lib/order/order";
import { findParts } from "@/lib/parts/resolver";
import type { PartsResult } from "@/lib/parts/types";
import { heroVehicle } from "../../helpers/fixtures";

const hero = heroFixture as Diagnosis;
let parts: PartsResult[];
beforeAll(async () => {
  parts = await findParts({ vehicle: heroVehicle, region: "US", diagnosis: hero }, { db: openDb(":memory:").db });
});

describe("buildOrder", () => {
  it("orders the top cause by default, grouped by supplier", () => {
    const order = buildOrder({ diagnosis: hero, parts, currency: "USD" });
    expect(order.lineCount).toBe(1);
    expect(order.groups).toHaveLength(1);
    expect(order.groups[0]).toMatchObject({ supplier: "AutoParts Store (fixture)", total: 520 });
    expect(order.groups[0].lines[0]).toMatchObject({ line: 1, partType: "Catalytic converter", position: "Bank 1", partNumber: "FX-CAT-1418", qty: 1, unitPrice: 520, extPrice: 520, verified: true, source: "mock" });
    expect(order.total).toBe(520);
  });

  it("applies offer and quantity overrides, and puts unpriced needs last", () => {
    const order = buildOrder({
      diagnosis: hero,
      parts,
      currency: "USD",
      selectedCauses: ["P0420:worn-cat", "P0420:o2-downstream", "P0420:exhaust-leak"],
      overrides: {
        "P0420:worn-cat:catalytic-converter:Bank 1": { offerIndex: 1 },
        "P0420:o2-downstream:o2-sensor-downstream:Bank 1 Sensor 2": { qty: 2 },
      },
    });
    expect(order.groups.map((g) => g.supplier)).toEqual(["OEM Dealer Parts (fixture)", UNPRICED]);
    expect(order.groups[0].lines.map((l) => [l.partNumber, l.qty, l.extPrice])).toEqual([
      ["FX-06K131701", 1, 1450],
      ["FX-OEM-O2-0001", 2, 190],
    ]);
    expect(order.groups[1].lines[0]).toMatchObject({ partType: "Exhaust gasket", unitPrice: null, line: 3 });
    expect(order).toMatchObject({ total: 1640, unpricedCount: 1, lineCount: 3 });
  });

  it("drops lines with qty 0", () => {
    const order = buildOrder({ diagnosis: hero, parts, currency: "USD", overrides: { "P0420:worn-cat:catalytic-converter:Bank 1": { qty: 0 } } });
    expect(order.lineCount).toBe(0);
    expect(order.total).toBe(0);
  });
});

describe("CSV", () => {
  it("escapes commas, quotes and newlines per RFC 4180", () => {
    expect(csvField("plain")).toBe("plain");
    expect(csvField("a,b")).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("line1\nline2")).toBe('"line1\nline2"');
    expect(csvField(null)).toBe("");
    expect(csvField(true)).toBe("true");
  });

  it("neutralizes spreadsheet formulas", () => {
    expect(csvField("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvField("@cmd")).toBe("'@cmd");
  });

  it("starts with a BOM and the exact header, CRLF line endings", () => {
    const csv = orderToCsv(buildOrder({ diagnosis: hero, parts, currency: "USD" }));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [header, first] = csv.slice(1).split("\r\n");
    expect(header).toBe(
      "line,finding_code,part_type,position,part_number,brand,kind,qty,unit_price,ext_price,currency,supplier,url,fitment,verified,retrieved_at,notes",
    );
    expect(header.split(",")).toEqual([...CSV_COLUMNS]);
    expect(first.startsWith("1,P0420,Catalytic converter,Bank 1,FX-CAT-1418,FixtureCat,aftermarket,1,520.00,520.00,USD,AutoParts Store (fixture),https://example.com/fixture/cat-1418,confirmed,true,")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("quotes a note containing a comma and a quote", () => {
    const order: Order = {
      currency: "USD",
      total: 0,
      lineCount: 1,
      unpricedCount: 1,
      groups: [
        {
          supplier: UNPRICED,
          total: 0,
          lines: [{ line: 1, needKey: "k", findingCode: "P0420", causeId: "c", partType: "Part, rear", qty: 1, unitPrice: null, extPrice: null, currency: "USD", supplier: UNPRICED, verified: false, notes: ['Say "OEM"', "second"] }],
        },
      ],
    };
    const row = orderToCsv(order).split("\r\n")[1];
    expect(row).toBe('1,P0420,"Part, rear",,,,,1,,,USD,Unpriced,,,false,,"Say ""OEM""; second"');
  });
});
