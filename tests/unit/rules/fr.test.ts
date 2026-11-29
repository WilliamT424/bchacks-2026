// @vitest-environment node
// French customer copy (issue #53): every code gets a French name, every red flag and headline the rules
// can produce has a French version, the tone rules still hold, and anything that doesn't match stays English.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Recall } from "@/lib/enrich/types";
import { DEMO_SCENARIO_IDS, demoScanAt, getDemoScenario } from "@/lib/demo";
import { COPY_FR, BANNED_WORDS_FR, customerFlagTextFr, customerHeadlineFr, odometerTextFr, plainForCodeFr } from "@/lib/rules/fr";
import { evaluate, scanHeadline } from "@/lib/rules/redflags";
import { RED_FLAG_IDS, type Units } from "@/lib/rules/types";
import type { ScanResult } from "@/lib/scan/types";

const kb = JSON.parse(fs.readFileSync(path.join(process.cwd(), "kb/dtc.json"), "utf8")) as { codes: { code: string }[] };

const RECALLS = [{}, {}] as unknown as Recall[];

const demoScans = DEMO_SCENARIO_IDS.flatMap((id) => {
  const scan = demoScanAt(getDemoScenario(id)!);
  return scan ? [scan] : [];
});

// The hero car with every other rule tripped too: light on and driven with it, pending and network codes,
// an odometer mismatch and a low battery with the engine off.
function everything(): ScanResult {
  const hero = structuredClone(demoScans[0]);
  hero.mil = { on: true, dtcCount: 2 };
  hero.withMil = { distanceKm: 40, minutes: 50 };
  hero.dtcs = [
    ...hero.dtcs,
    { code: "P0171", kind: "pending", ecu: "7E8", system: "powertrain", generic: true },
    { code: "U0100", kind: "stored", ecu: "7E8", system: "network", generic: true },
  ];
  hero.odometer = { ...hero.odometer, userKm: 90000, pidKm: 145000 };
  hero.engineRunning = false;
  hero.live = { ...hero.live, moduleV: 11.6 };
  hero.complete = false;
  return hero;
}

// A scan that finished although the warning light and codes weren't all read (#155). It can't be part of the
// car above, which is unfinished.
function unreadCodes(): ScanResult {
  const car = structuredClone(demoScans[0]);
  car.dtcs = [];
  car.complete = true;
  car.errors = [{ step: "mil", code: "timeout", message: "No answer" }];
  return car;
}

describe("plainForCodeFr", () => {
  it.each(kb.codes.map((c) => c.code))("%s has a specific French name", (code) => {
    const { title, area } = plainForCodeFr(code);
    expect(title).not.toMatch(/^une anomalie touchant /);
    expect(area).not.toMatch(/^the |^an /);
  });

  it("falls back to the French code group for unknown codes", () => {
    expect(plainForCodeFr("P0299").title).toBe("une anomalie touchant le mélange d'air et de carburant");
    expect(plainForCodeFr("B1234").title).toBe("une anomalie touchant l'électronique de la carrosserie");
    expect(plainForCodeFr("p0304").title).toBe("raté d'allumage dans le cylindre 4");
  });
});

describe("French red flags", () => {
  for (const units of ["metric", "imperial"] as Units[]) {
    it(`translates every flag and headline the demo cars and an all-rules car produce (${units})`, () => {
      const seen = new Set<string>();
      for (const scan of [...demoScans, everything(), unreadCodes()]) {
        const flags = evaluate(scan, { units, recalls: RECALLS });
        for (const flag of flags) {
          seen.add(flag.id);
          const fr = customerFlagTextFr(flag, scan, units);
          expect(fr, flag.id).toBeTruthy();
          expect(fr).not.toBe(flag.customerText);
        }
        expect(customerHeadlineFr(scanHeadline(scan, flags, units).customer, scan, flags, units)).toBeTruthy();
      }
      expect([...seen].sort()).toEqual([...RED_FLAG_IDS].sort());
    });
  }

  it("keeps the English when the stored text no longer matches the rules", () => {
    const scan = demoScans[0];
    const [flag] = evaluate(scan, { units: "metric" });
    expect(customerFlagTextFr({ ...flag, customerText: "Some older wording." }, scan, "metric")).toBeNull();
    expect(customerHeadlineFr("Some older wording.", scan, [], "metric")).toBeNull();
  });

  it("names the battery as a cause whenever it mentions a reset, and never accuses anyone", () => {
    const texts = [
      ...Object.values(COPY_FR).flatMap((v) => (typeof v === "string" ? [v] : [])),
      COPY_FR.clearedRecent(true),
      COPY_FR.clearedRecent(false),
      COPY_FR.clearedPermanent(["P0420"]),
      COPY_FR.clearedPermanent(["P0420", "P0300"]),
    ];
    for (const text of texts) {
      if (/réinitialis/.test(text)) expect(text).toMatch(/batterie/);
      for (const word of BANNED_WORDS_FR) expect(text.toLowerCase()).not.toContain(word);
    }
  });

  it("formats distances the French-Canadian way", () => {
    expect(odometerTextFr(145000, "metric").replace(/\s/g, " ")).toBe("145 000 km");
    expect(COPY_FR.milDistance(16, "imperial")).toBe("La voiture a roulé 10 milles avec le témoin d'anomalie allumé.");
  });
});
