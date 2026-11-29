// Reads a typed odometer back with thousands separators, so an extra or missing zero is easy to spot (#105).
import type { DistanceUnit } from "./format";

const VERY_HIGH: Record<DistanceUnit, number> = { km: 500_000, mi: 310_000 };

export function odometerReadback(typed: string, unit: DistanceUnit): { text: string; high: boolean } | null {
  const value = Number(typed);
  if (!typed.trim() || !Number.isFinite(value) || value <= 0) return null;
  return { text: `${value.toLocaleString("en-US")} ${unit}`, high: value > VERY_HIGH[unit] };
}
