import { describe, expect, it } from "vitest";
import { canReadBarcodes, pickVin, vinFromPhoto } from "@/components/barcodeVin";

describe("pickVin", () => {
  it("takes the barcode that is a VIN and drops the import prefix", () => {
    expect(pickVin(["12345", "I3VW2K7AJ9EM388202"])).toBe("3VW2K7AJ9EM388202");
  });

  it("returns null when nothing on the label is a VIN", () => {
    expect(pickVin(["12345", "TIRE-225/45R17"])).toBeNull();
    expect(pickVin([])).toBeNull();
  });
});

describe("without BarcodeDetector", () => {
  it("says so and reads nothing", async () => {
    expect(canReadBarcodes()).toBe(false);
    expect(await vinFromPhoto(new Blob())).toBeNull();
  });
});
