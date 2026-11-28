// ScanResult: the JSON the phone POSTs after a scan (PLAN.md §10.2).
// Created by the backend because the appraisal API validates it; the scan orchestrator (§10) builds it.
// Pure and isomorphic: safe to import from the browser.

import { z } from "zod/v4";

export const DTC_CODE_PATTERN = /^[PCBU][0-3][0-9A-F]{3}$/;

export const DtcKindSchema = z.enum(["stored", "pending", "permanent"]);
export type DtcKind = z.infer<typeof DtcKindSchema>;

// §8.7
export const DtcSchema = z.object({
  code: z.string().regex(DTC_CODE_PATTERN),
  kind: DtcKindSchema,
  ecu: z.string(),
  system: z.enum(["powertrain", "chassis", "body", "network"]),
  generic: z.boolean(),
});
export type Dtc = z.infer<typeof DtcSchema>;

// §8.8: continuous monitors, spark-ignition monitors (bytes C/D), then compression-ignition (P1).
export const MONITOR_NAMES = [
  "misfire",
  "fuelSystem",
  "components",
  "catalyst",
  "heatedCatalyst",
  "evap",
  "secondaryAir",
  "acRefrigerant",
  "o2Sensor",
  "o2Heater",
  "egrVvt",
  "nmhcCatalyst",
  "noxScr",
  "boostPressure",
  "exhaustGasSensor",
  "pmFilter",
] as const;
export const MonitorNameSchema = z.enum(MONITOR_NAMES);
export type MonitorName = z.infer<typeof MonitorNameSchema>;

export const MonitorStateSchema = z.enum(["unsupported", "complete", "incomplete"]);
export type MonitorState = z.infer<typeof MonitorStateSchema>;

export const MonitorStatusSchema = z.object({ state: MonitorStateSchema, continuous: z.boolean() });

const nullableNumber = z.number().nullable();

export const ScanResultSchema = z.object({
  schemaVersion: z.literal(1),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number().nonnegative(),
  transport: z.enum(["webbluetooth", "mock", "websocket"]),
  scenarioId: z.string().optional(),
  adapter: z.object({
    version: z.string().nullable(),
    protocol: z.string().nullable(),
    protocolLabel: z.string().nullable(),
    voltage: nullableNumber,
  }),
  vin: z.object({
    value: z.string().nullable(),
    source: z.enum(["obd", "manual"]).nullable(),
    checkDigitValid: z.boolean().nullable(),
  }),
  ecus: z.array(z.string()),
  supportedPids: z.record(z.string(), z.array(z.string())),
  mil: z.object({ on: z.boolean(), dtcCount: z.number().int().nonnegative() }),
  // A monitor the car doesn't report may be absent or marked "unsupported".
  monitors: z.partialRecord(MonitorNameSchema, MonitorStatusSchema),
  ignition: z.enum(["spark", "compression"]).nullable(),
  dtcs: z.array(DtcSchema),
  sinceCleared: z.object({
    distanceKm: nullableNumber,
    warmups: nullableNumber,
    minutes: nullableNumber,
    saturated: z.object({ distance: z.boolean(), warmups: z.boolean() }),
  }),
  withMil: z.object({ distanceKm: nullableNumber, minutes: nullableNumber }),
  freezeFrame: z
    .object({
      dtc: z.string().nullable(),
      rpm: z.number().optional(),
      coolantC: z.number().optional(),
      speedKph: z.number().optional(),
      loadPct: z.number().optional(),
    })
    .nullable(),
  live: z
    .object({
      loadPct: z.number(),
      coolantC: z.number(),
      rpm: z.number(),
      speedKph: z.number(),
      runtimeS: z.number(),
      fuelPct: z.number(),
      moduleV: z.number(),
    })
    .partial(),
  odometer: z.object({ pidKm: nullableNumber, userKm: z.number().nonnegative() }),
  engineRunning: z.boolean().nullable(),
  errors: z.array(z.object({ step: z.string(), code: z.string(), message: z.string() })),
  complete: z.boolean(),
  rawLog: z.array(z.string()).optional(),
});
export type ScanResult = z.infer<typeof ScanResultSchema>;
