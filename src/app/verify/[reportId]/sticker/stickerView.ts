// The printable window sticker (issue #48): what goes on the card a dealer puts in the car window.
// Facts only, and one neutral line: the sticker never says the car is good or bad, it points to the report.
import type { SignedReportPayload } from "@/lib/report/payload";

export type Sticker = {
  vehicle: string;
  vin: string | null;
  scanned: string;
  line: string;
  demo: boolean;
};

export const STICKER_LINE =
  "This car's computer was scanned. Scan the code to see what it reported and to check the report has not changed since it was signed.";

export function stickerView(report: SignedReportPayload, locale?: string): Sticker {
  const v = report.vehicle;
  return {
    vehicle: v ? `${v.year} ${v.make} ${v.model} ${v.trim ?? ""}`.trim() : "Vehicle not identified",
    // Only the VIN the car reported: a typed VIN is not evidence, so it doesn't go on the window.
    vin: report.vinFromEcu,
    scanned: new Date(report.scannedAt).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" }),
    line: STICKER_LINE,
    demo: report.demo,
  };
}
