// @vitest-environment node
// Protects the tone of the copy (PLAN.md §5, §16.7): no banned words in the copy files, the fixtures or
// any text the rules engine generates, cleared-code wording that names the battery too, and the unit
// formatting (15 km → "9 mi").

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BANNED_WORDS, COPY } from "@/lib/rules/copy";
import { distanceEvidence, distanceShort, distanceText, odometerText } from "@/lib/rules/format";
import { evaluate, scanHeadline } from "@/lib/rules/redflags";
import type { Units } from "@/lib/rules/types";
import type { ScanResult } from "@/lib/scan/types";
import { heroScan } from "../../helpers/fixtures";

const BANNED = new RegExp(`\\b(${BANNED_WORDS.join("|")})\\b`, "i");
const root = process.cwd();

// Copy files, and every fixture folder: anything a dealer or customer could end up reading.
const COPY_FILES = ["src/lib/rules", "src/lib/errors", "src/lib/report/status.ts", "src/lib/db/report.ts", "src/lib/enrich/enrich.ts"];
const FIXTURE_DIRS = ["kb", "tests/fixtures", "src/lib/demo", "src/lib/ai/fixtures", "src/lib/enrich/fixtures", "src/lib/parts/fixtures"];

function filesUnder(rel: string): string[] {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [abs];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => filesUnder(path.join(rel, e.name)));
}

describe("banned words (§16.7)", () => {
  it("the list is the plan's five words", () => {
    expect([...BANNED_WORDS]).toEqual(["tampered", "fraud", "hiding", "lied", "scam"]);
  });

  it.each([...COPY_FILES, ...FIXTURE_DIRS])("none in %s", (rel) => {
    const files = filesUnder(rel).filter((f) => /\.(ts|json|txt|md)$/.test(f));
    expect(files.length, rel).toBeGreaterThan(0);
    for (const file of files) {
      // The one line that defines the list is the only allowed mention.
      const text = fs
        .readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => !line.includes("BANNED_WORDS ="))
        .join("\n");
      expect(BANNED.exec(text)?.[0], path.relative(root, file)).toBeUndefined();
    }
  });

  it("none in any text the rules engine generates", () => {
    // A scan that trips every rule at once.
    const everything: ScanResult = {
      ...heroScan,
      mil: { on: true, dtcCount: 2 },
      dtcs: [
        ...heroScan.dtcs,
        { code: "P0301", kind: "pending", ecu: "7E8", system: "powertrain", generic: true },
        { code: "U0100", kind: "stored", ecu: "7E8", system: "network", generic: true },
      ],
      withMil: { distanceKm: 140, minutes: 300 },
      odometer: { pidKm: 141200, userKm: 93342 },
      live: { moduleV: 12.4 },
      complete: false,
      errors: [{ step: "vin", code: "vin_unreadable", message: "The car didn't report its VIN." }],
    };
    const recall = { campaignNumber: "X", component: "X", summary: "X", consequence: "X", remedy: "X", reportReceivedDate: null, source: "fixture" as const };
    for (const units of ["imperial", "metric"] as Units[]) {
      for (const scan of [heroScan, everything]) {
        const flags = evaluate(scan, { units, recalls: [recall, recall] });
        const headline = scanHeadline(scan, flags, units);
        const text = JSON.stringify({ flags, headline });
        expect(BANNED.exec(text)?.[0]).toBeUndefined();
      }
    }
  });
});

describe("cleared-code wording stays neutral", () => {
  it("names both causes of a reset", () => {
    const cleared = evaluate(heroScan).find((f) => f.id === "RF-CLEARED-RECENT")!;
    expect(cleared.customerText).toMatch(/clearing codes or by disconnecting the battery/);
    expect(COPY.resetCauses).toMatch(/battery is disconnected/);
    expect(scanHeadline(heroScan, evaluate(heroScan)).customer).toMatch(/battery is disconnected/);
  });
});

describe("units formatting", () => {
  it("15 km → 9 miles / 9 mi in imperial, 15 km in metric", () => {
    expect(distanceText(15, "imperial")).toBe("9 miles");
    expect(distanceShort(15, "imperial")).toBe("9 mi");
    expect(distanceEvidence(15, "imperial")).toBe("15 km (9 mi)");
    expect(distanceText(15, "metric")).toBe("15 km");
    expect(distanceEvidence(15, "metric")).toBe("15 km");
  });

  it("singular, under one unit, and thousands separators", () => {
    expect(distanceText(1.6, "imperial")).toBe("1 mile");
    expect(distanceText(0.3, "imperial")).toBe("less than 1 mile");
    expect(distanceText(0.3, "metric")).toBe("less than 1 km");
    expect(odometerText(180890, "imperial")).toBe("180,890 km (112,400 mi)");
  });
});
