// Unit tests for the enrich fixtures lookup helpers (PLAN.md §12).
// Pure functions — no network, no mocks beyond the JSON the module already imports.

import { describe, expect, it } from "vitest";
import { recallFixtureFor, recallKey, vpicFixtureFor } from "../../../src/lib/enrich/fixtures/index";
import clearedJettaRecalls from "../../../src/lib/enrich/fixtures/recalls/cleared-jetta.json";
import clearedJettaVpic from "../../../src/lib/enrich/fixtures/vpic/cleared-jetta.json";

const JETTA_VIN = clearedJettaVpic.Results[0].VIN;
const JETTA_MAKE = clearedJettaRecalls.make;
const JETTA_MODEL = clearedJettaRecalls.model;
const JETTA_YEAR = Number(clearedJettaRecalls.modelYear);

describe("recallKey", () => {
  it("lower-cases and trims make/model and builds a pipe-delimited key", () => {
    expect(recallKey("Volkswagen", "Jetta", 2019)).toBe("volkswagen|jetta|2019");
  });

  it("trims surrounding whitespace on every field", () => {
    expect(recallKey("  VW  ", "  Jetta  ", " 2019 ")).toBe("vw|jetta|2019");
  });

  it("accepts the year as a string", () => {
    expect(recallKey("Toyota", "Camry", "2021")).toBe("toyota|camry|2021");
  });

  it("does not throw on empty strings", () => {
    expect(recallKey("", "", 0)).toBe("||0");
  });
});

describe("vpicFixtureFor", () => {
  it("returns the fixture whose VIN matches", () => {
    const fixture = vpicFixtureFor(JETTA_VIN);
    expect(fixture).not.toBeNull();
    expect(fixture?.Results[0].VIN).toBe(JETTA_VIN);
  });

  it("is case-insensitive about the VIN", () => {
    expect(vpicFixtureFor(JETTA_VIN.toLowerCase())).toEqual(vpicFixtureFor(JETTA_VIN));
  });

  it("returns null for an unknown VIN", () => {
    expect(vpicFixtureFor("1HGCM82633A004352")).toBeNull();
  });

  it("returns null for an empty string", () => {
    expect(vpicFixtureFor("")).toBeNull();
  });
});

describe("recallFixtureFor", () => {
  it("returns the fixture matching make/model/year", () => {
    const fixture = recallFixtureFor(JETTA_MAKE, JETTA_MODEL, JETTA_YEAR);
    expect(fixture).not.toBeNull();
    expect(fixture?.make).toBe(JETTA_MAKE);
    expect(fixture?.model).toBe(JETTA_MODEL);
  });

  it("is case-insensitive about make and model", () => {
    expect(recallFixtureFor("volkswagen", "jetta", JETTA_YEAR)).toEqual(
      recallFixtureFor(JETTA_MAKE, JETTA_MODEL, JETTA_YEAR),
    );
  });

  it("returns null for an unknown combination", () => {
    expect(recallFixtureFor("Honda", "Civic", 1995)).toBeNull();
  });

  it("returns null for empty strings", () => {
    expect(recallFixtureFor("", "", 0)).toBeNull();
  });
});