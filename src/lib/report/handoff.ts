// The packet a buyer can hand a mechanic (issue #163): one scan's facts, kept apart from what this app makes of
// them, plus questions to ask. Every value comes from the scan or a named recall source; what is missing says so.
// It is given no customer name. Pure and isomorphic; no AI.
import type { Recall } from "../enrich/types";
import { CODE_STATUS } from "../rules/codeStatus";
import { odometerText, speedText, tempText, voltsText } from "../rules/format";
import { MONITOR_PLAIN, plainForCode } from "../rules/plain";
import type { RedFlag, Units } from "../rules/types";
import { MONITOR_NAMES, type DtcKind, type ScanResult } from "../scan/types";

export type HandoffInput = {
  scan: ScanResult;
  units: Units;
  vehicle: { year: number; make: string; model: string; trim?: string; source?: string } | null;
  redFlags: RedFlag[];
  recalls: Recall[] | null;
};

export type HandoffRow = { label: string; value: string };
export type HandoffSection = { title: string; note?: string; rows: HandoffRow[] };
export type Handoff = {
  demo: boolean;
  capturedAt: string;
  // Read from the car or typed in; nothing here is a judgement.
  measured: HandoffSection[];
  codeStatuses: DtcKind[];
  // This app's rules applied to the facts above.
  interpretations: string[];
  recalls: { note: string; items: Array<{ title: string; summary: string; source: string }> };
  questions: string[];
};

const NOT_REPORTED = "Not reported";
const MONITOR_STATE = { complete: "Complete", incomplete: "Not finished", unsupported: "Not supported" } as const;
const SOURCE = { nhtsa: "NHTSA", fixture: "Demo data, not a real recall" } as const;

const text = <T>(value: T | null | undefined, format: (v: T) => string) => (value === null || value === undefined ? NOT_REPORTED : format(value));

function measured({ scan, units, vehicle }: HandoffInput): HandoffSection[] {
  const distance = (km: number | null) => text(km, (v) => odometerText(v, units));
  const { live, freezeFrame: frame } = scan;
  const monitors = MONITOR_NAMES.flatMap((name) => {
    const status = scan.monitors[name];
    return status && status.state !== "unsupported" ? [{ label: MONITOR_PLAIN[name].label, value: MONITOR_STATE[status.state] }] : [];
  });

  const sections: HandoffSection[] = [
    {
      title: "Vehicle",
      rows: [
        {
          label: "Year, make, model",
          value: vehicle
            ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() + (vehicle.source === "manual" ? " (typed in)" : "")
            : NOT_REPORTED,
        },
        { label: scan.vin.source === "manual" ? "VIN (typed in, not from the car)" : "VIN read from the car", value: scan.vin.value ?? NOT_REPORTED },
        { label: "Odometer (typed in)", value: distance(scan.odometer.userKm) },
        { label: "Odometer (from the car)", value: distance(scan.odometer.pidKm) },
      ],
    },
    {
      title: "Fault codes and warning light",
      rows: [
        { label: "Check-engine light", value: scan.mil.on ? "On" : "Off" },
        ...(scan.dtcs.length === 0
          ? [{ label: "Fault codes", value: scan.complete && scan.errors.length === 0 ? "None reported" : "None reported (not every check ran)" }]
          : scan.dtcs.map((d) => ({ label: `${d.code} · ${CODE_STATUS[d.kind].label}`, value: plainForCode(d.code).title }))),
      ],
    },
    {
      title: "Reset history",
      note: "These counters restart when codes are cleared or the battery is disconnected.",
      rows: [
        { label: "Distance since codes cleared", value: distance(scan.sinceCleared.distanceKm) },
        { label: "Warm-ups since cleared", value: text(scan.sinceCleared.warmups, String) },
        { label: "Distance with light on", value: distance(scan.withMil.distanceKm) },
      ],
    },
    { title: "Self-tests", rows: monitors.length ? monitors : [{ label: "Self-tests", value: NOT_REPORTED }] },
    {
      title: "Sensor readings during the scan",
      note: "One reading of each, taken once. The signed report does not cover these.",
      rows: [
        { label: "Engine running", value: text(scan.engineRunning, (v) => (v ? "Yes" : "No")) },
        { label: "Engine speed", value: text(live.rpm, (v) => `${v} rpm`) },
        { label: "Coolant", value: text(live.coolantC, (v) => tempText(v, units)) },
        { label: "Engine load", value: text(live.loadPct, (v) => `${Math.round(v)}%`) },
        { label: "Road speed", value: text(live.speedKph, (v) => speedText(v, units)) },
        { label: "Fuel level", value: text(live.fuelPct, (v) => `${Math.round(v)}%`) },
        { label: "Voltage at the engine computer", value: text(live.moduleV, voltsText) },
        { label: "Voltage at the adapter", value: text(scan.adapter.voltage, voltsText) },
      ],
    },
  ];

  if (frame?.dtc) {
    sections.push({
      title: "Snapshot saved with a code",
      note: `What the car recorded when it set ${frame.dtc}.`,
      rows: [
        { label: "Engine speed", value: text(frame.rpm, (v) => `${v} rpm`) },
        { label: "Coolant", value: text(frame.coolantC, (v) => tempText(v, units)) },
        { label: "Road speed", value: text(frame.speedKph, (v) => speedText(v, units)) },
        { label: "Engine load", value: text(frame.loadPct, (v) => `${Math.round(v)}%`) },
      ],
    });
  }
  if (!scan.complete || scan.errors.length > 0) {
    sections.push({
      title: "Checks that did not run",
      rows: scan.errors.length
        ? scan.errors.map((e) => ({ label: e.step, value: e.message }))
        : [{ label: "Scan", value: "Did not finish" }],
    });
  }
  return sections;
}

function questions({ scan, redFlags, recalls }: HandoffInput): string[] {
  const out: string[] = [];
  for (const code of new Set(scan.dtcs.map((d) => d.code))) {
    out.push(`${code} (${plainForCode(code).title}): what would you check to find the cause?`);
  }
  if (redFlags.some((f) => f.id === "RF-CLEARED-RECENT")) {
    out.push("The fault memory was reset recently. Which problems might not have had time to show up again, and can you check for them?");
  }
  if (Object.values(scan.monitors).some((m) => m?.state === "incomplete")) {
    out.push("Some self-tests had not finished. Can you check those systems, or scan again after more driving?");
  }
  if (scan.mil.on) out.push("The check-engine light was on. Is the car safe to drive as it is?");
  if (!scan.complete || scan.errors.length > 0) out.push("Not every check ran. Can you scan the car again with your own tool?");
  if (recalls?.length) out.push("Can you or a dealer check by VIN whether these recalls have been done?");
  out.push("What did you find that a computer scan can't see, such as brakes, tires, rust, leaks and suspension?");
  return out;
}

const RECALL_NOTE =
  "Listed for this model and year, not this exact car, so they may already have been done. The time of the recall lookup was not recorded.";

export function buildHandoff(input: HandoffInput): Handoff {
  const { scan, redFlags, recalls } = input;
  return {
    demo: scan.transport === "mock",
    capturedAt: scan.finishedAt,
    measured: measured(input),
    codeStatuses: scan.dtcs.map((d) => d.kind),
    interpretations: redFlags.map((f) => f.title),
    recalls: {
      note: recalls === null ? "Recalls were not checked." : recalls.length === 0 ? "No recalls were listed for this model and year." : RECALL_NOTE,
      items: (recalls ?? []).map((r) => ({ title: `${r.component} (${r.campaignNumber})`, summary: r.summary, source: SOURCE[r.source] })),
    },
    questions: questions(input),
  };
}
