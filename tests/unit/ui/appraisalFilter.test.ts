import { describe, expect, it } from "vitest";
import { filterAppraisals, isFiltering, NO_FILTER, statusesIn } from "@/components/appraisalFilter";

const row = (status: string, high: number, vehicle: [number, string, string, string | null] | null) => ({
  status,
  flagCounts: { high },
  vehicle: vehicle && { year: vehicle[0], make: vehicle[1], model: vehicle[2], trim: vehicle[3] },
});

const jetta = row("scanned", 2, [2014, "Volkswagen", "Jetta", "SE"]);
const civic = row("scanned", 0, [2018, "Honda", "Civic", null]);
const camry = row("draft", 0, [2014, "Toyota", "Camry", "LE"]);
const pending = row("draft", 0, null);
const all = [jetta, civic, camry, pending];

describe("filterAppraisals (#38)", () => {
  it("returns everything with no filter", () => {
    expect(filterAppraisals(all, NO_FILTER)).toEqual(all);
    expect(isFiltering(NO_FILTER)).toBe(false);
  });

  it("matches every word against year, make, model and trim, ignoring case and order", () => {
    expect(filterAppraisals(all, { ...NO_FILTER, query: "jetta 2014" })).toEqual([jetta]);
    expect(filterAppraisals(all, { ...NO_FILTER, query: "2014" })).toEqual([jetta, camry]);
    expect(filterAppraisals(all, { ...NO_FILTER, query: "  HONDA " })).toEqual([civic]);
    expect(filterAppraisals(all, { ...NO_FILTER, query: "toyota le" })).toEqual([camry]);
  });

  it("filters by status and by high-severity flags", () => {
    expect(filterAppraisals(all, { ...NO_FILTER, status: "draft" })).toEqual([camry, pending]);
    expect(filterAppraisals(all, { ...NO_FILTER, highOnly: true })).toEqual([jetta]);
  });

  it("finds nothing when nothing matches", () => {
    const f = { ...NO_FILTER, query: "ford" };
    expect(isFiltering(f)).toBe(true);
    expect(filterAppraisals(all, f)).toEqual([]);
  });

  it("lists the statuses present", () => {
    expect(statusesIn(all)).toEqual(["scanned", "draft"]);
  });

  it("also matches the customer's first name, even before the vehicle is known (#29)", () => {
    const priya = { ...pending, customerFirstName: "Priya" };
    const sam = { ...jetta, customerFirstName: "Sam" };
    const list = [priya, sam, civic];
    expect(filterAppraisals(list, { ...NO_FILTER, query: "priya" })).toEqual([priya]);
    expect(filterAppraisals(list, { ...NO_FILTER, query: "sam jetta" })).toEqual([sam]);
    expect(filterAppraisals(list, { ...NO_FILTER, query: "civic sam" })).toEqual([]);
  });
});
