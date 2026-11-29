// Runtime validation for scenario adapter and value ranges.
// Catches malformed JSON fixtures at load time (e.g. latencyMs [500, 100], fuelPct 150)
// so the mock transport doesn't silently produce garbage. Pure TypeScript.

import type { Scenario } from "./scenario";

export interface ScenarioValidationError {
  path: string;
  message: string;
}

export function validateScenario(s: Scenario): ScenarioValidationError[] {
  const errors: ScenarioValidationError[] = [];
  const behavior = s.adapter.behavior;

  // 1. adapter.behavior.latencyMs: both ≥ 0, first ≤ second
  if (behavior?.latencyMs) {
    const [min, max] = behavior.latencyMs;
    if (min < 0 || max < 0) {
      errors.push({
        path: "adapter.behavior.latencyMs",
        message: `latencyMs values must be ≥ 0, got [${min}, ${max}]`,
      });
    } else if (min > max) {
      errors.push({
        path: "adapter.behavior.latencyMs",
        message: `latencyMs min (${min}) must be ≤ max (${max})`,
      });
    }
  }

  // 2. adapter.behavior.disconnectAfterCommands: integer ≥ 1
  if (behavior?.disconnectAfterCommands !== undefined) {
    const d = behavior.disconnectAfterCommands;
    if (!Number.isInteger(d) || d < 1) {
      errors.push({
        path: "adapter.behavior.disconnectAfterCommands",
        message: `disconnectAfterCommands must be an integer ≥ 1, got ${d}`,
      });
    }
  }

  // 3–6. Per-ECU value ranges and supportedPids
  for (const ecu of s.ecus) {
    const v = ecu.values;

    // 3. fuelPct / loadPct / throttlePct: 0 ≤ v ≤ 100
    if (v.fuelPct !== undefined && (v.fuelPct < 0 || v.fuelPct > 100)) {
      errors.push({ path: "values.fuelPct", message: `fuelPct must be between 0 and 100, got ${v.fuelPct}` });
    }
    if (v.loadPct !== undefined && (v.loadPct < 0 || v.loadPct > 100)) {
      errors.push({ path: "values.loadPct", message: `loadPct must be between 0 and 100, got ${v.loadPct}` });
    }
    if (v.throttlePct !== undefined && (v.throttlePct < 0 || v.throttlePct > 100)) {
      errors.push({ path: "values.throttlePct", message: `throttlePct must be between 0 and 100, got ${v.throttlePct}` });
    }

    // 4. rpm / speedKph / mafGs: ≥ 0
    if (v.rpm !== undefined && v.rpm < 0) {
      errors.push({ path: "values.rpm", message: `rpm must be ≥ 0, got ${v.rpm}` });
    }
    if (v.speedKph !== undefined && v.speedKph < 0) {
      errors.push({ path: "values.speedKph", message: `speedKph must be ≥ 0, got ${v.speedKph}` });
    }
    if (v.mafGs !== undefined && v.mafGs < 0) {
      errors.push({ path: "values.mafGs", message: `mafGs must be ≥ 0, got ${v.mafGs}` });
    }

    // 5. moduleV: > 0
    if (v.moduleV !== undefined && v.moduleV <= 0) {
      errors.push({ path: "values.moduleV", message: `moduleV must be > 0, got ${v.moduleV}` });
    }

    // 6. supportedPids entries: exactly 2 hex characters
    for (const pid of ecu.supportedPids) {
      if (!/^[0-9A-Fa-f]{2}$/.test(pid)) {
        errors.push({
          path: "supportedPids",
          message: `invalid PID "${pid}" — must be exactly 2 hex characters (0–9, A–F)`,
        });
      }
    }
  }

  return errors;
}