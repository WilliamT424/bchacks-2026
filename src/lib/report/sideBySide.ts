// Two signed reports set side by side (issue #172), for a buyer choosing between cars. It lists what each report
// says and never scores, ranks or recommends. Pure; the caller passes a report only when its signature checked out.
import { odometerText } from "../rules/format";
import { MONITOR_PLAIN } from "../rules/plain";
import { MONITOR_NAMES } from "../scan/types";
import type { SignedReportPayload } from "./payload";

export const NOT_REPORTED = "Not reported";
export const NOT_AVAILABLE = "Not available";

export type SideBySideRow = { label: string; a: string; b: string };
export type SideBySide = { notices: string[]; sections: Array<{ title: string; rows: SideBySideRow[] }> };

/** The report id in a pasted verify link, or in a bare id. Null for anything else. */
export function reportIdFrom(input: string): string | null {
  const text = input.trim();
  const id = text.includes("/") ? /\/verify\/([A-Za-z0-9_-]+)\/?(?:[?#]|$)/.exec(text)?.[1] : text;
  return id && /^[A-Za-z0-9_-]{16,}$/.test(id) ? id : null;
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const distance = (r: SignedReportPayload, km: number | null) => (km === null ? NOT_REPORTED : odometerText(km, r.units));
// An empty code list from a partial scan is not the same as a car with no codes.
const codes = (r: SignedReportPayload, list: string[]) =>
  list.length > 0 ? list.join(", ") : r.scanComplete ? "None reported" : "None reported (scan incomplete)";
const MONITOR_STATE = { complete: "Complete", incomplete: "Not finished", unsupported: "Not supported" } as const;

type Read = (r: SignedReportPayload) => string;

const SECTIONS: Array<{ title: string; rows: Array<[string, Read]> }> = [
  {
    title: "Vehicle",
    rows: [
      [
        "Year, make, model",
        ({ vehicle: v }) =>
          v ? `${v.year} ${v.make} ${v.model} ${v.trim ?? ""}`.trim() + (v.typedByHand ? " (typed in)" : "") : NOT_REPORTED,
      ],
      ["VIN read from the car", (r) => r.vinFromEcu ?? NOT_REPORTED],
      ["VIN typed in (not from the car)", (r) => r.vinEnteredByUser ?? "None"],
      ["Odometer (typed in)", (r) => distance(r, r.odometer.userKm)],
      ["Odometer (from the car)", (r) => distance(r, r.odometer.pidKm)],
    ],
  },
  {
    title: "The scan",
    rows: [
      ["Scanned", (r) => when(r.scannedAt)],
      ["Source", (r) => (r.demo ? "Demo data, not a real car" : "Car")],
      ["Scan", (r) => (r.scanComplete ? "Complete" : "Incomplete")],
    ],
  },
  {
    title: "Fault codes",
    rows: [
      ["Check-engine light", (r) => (r.mil.on ? "On" : "Off")],
      ["Stored", (r) => codes(r, r.dtcs.stored)],
      ["Pending", (r) => codes(r, r.dtcs.pending)],
      ["Permanent", (r) => codes(r, r.dtcs.permanent)],
    ],
  },
  {
    // A recent reset empties the code lists, so it sits right next to them.
    title: "Reset history and warnings",
    rows: [
      ["Distance since codes cleared", (r) => distance(r, r.resetEvidence.distanceSinceClearedKm)],
      ["Warm-ups since cleared", (r) => r.resetEvidence.warmupsSinceCleared?.toString() ?? NOT_REPORTED],
      ["What stood out", (r) => r.redFlags.map((f) => f.title).join("; ") || "No warnings from this scan"],
    ],
  },
];

function notices(a: SignedReportPayload, b: SignedReportPayload): string[] {
  const out: string[] = [];
  if (a.reportId === b.reportId) out.push("Both links are the same report.");
  else if (a.vinFromEcu && a.vinFromEcu === b.vinFromEcu) out.push("Both reports have the same VIN: they are two scans of one car.");
  const apart = Math.abs(Date.parse(a.scannedAt) - Date.parse(b.scannedAt));
  const days = Math.floor(apart / 86_400_000);
  if (days >= 1) out.push(`The scans were taken ${days} ${days === 1 ? "day" : "days"} apart. Each shows its car as it was then.`);
  else if (apart >= 60_000) out.push("The scans were taken at different times. Each shows its car as it was then.");
  if (a.demo !== b.demo) out.push("One report is demo data, not a real car.");
  return out;
}

export function sideBySide(a: SignedReportPayload | null, b: SignedReportPayload | null): SideBySide {
  const row = (label: string, read: Read): SideBySideRow => ({ label, a: a ? read(a) : NOT_AVAILABLE, b: b ? read(b) : NOT_AVAILABLE });
  const selfTests = MONITOR_NAMES.filter((name) => a?.monitors[name] || b?.monitors[name]).map((name) =>
    row(MONITOR_PLAIN[name].label, (r) => {
      const state = r.monitors[name];
      return state ? MONITOR_STATE[state] : NOT_REPORTED;
    }),
  );
  const sections = SECTIONS.map((s) => ({ title: s.title, rows: s.rows.map(([label, read]) => row(label, read)) }));
  if (selfTests.length > 0) sections.push({ title: "Self-tests", rows: selfTests });
  return { notices: a && b ? notices(a, b) : [], sections: a || b ? sections : [] };
}
