// Unit-aware text for red-flag copy (PLAN.md §11 "Units"). Values stay in km internally; only the text
// changes. Pure: takes the units as an argument instead of reading the server config.
import type { Units } from "./types";

export const KM_PER_MILE = 1.60934;

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export const formatInt = (n: number): string => whole.format(Math.round(n));

function inUnits(km: number, units: Units): { n: number; one: string; many: string; short: string } {
  return units === "imperial"
    ? { n: Math.round(km / KM_PER_MILE), one: "mile", many: "miles", short: "mi" }
    : { n: Math.round(km), one: "km", many: "km", short: "km" };
}

// Titles and sentences: 15 km → "9 miles" (imperial) or "15 km" (metric).
export function distanceText(km: number, units: Units): string {
  const d = inUnits(km, units);
  if (d.n < 1) return `less than 1 ${d.one}`;
  return `${formatInt(d.n)} ${d.n === 1 ? d.one : d.many}`;
}

// Headlines: 15 km → "9 mi" (imperial) or "15 km" (metric).
export function distanceShort(km: number, units: Units): string {
  const d = inUnits(km, units);
  if (d.n < 1) return `<1 ${d.short}`;
  return `${formatInt(d.n)} ${d.short}`;
}

// Evidence values (§16.6 S4): "15 km (9 mi)" in imperial, "15 km" in metric.
export function distanceEvidence(km: number, units: Units): string {
  const metric = `${formatInt(km)} km`;
  return units === "imperial" ? `${metric} (${formatInt(km / KM_PER_MILE)} mi)` : metric;
}

// Odometer readings: "93,342 km (58,000 mi)" in imperial, "93,342 km" in metric.
export const odometerText = distanceEvidence;

export function minutesText(minutes: number): string {
  if (minutes < 120) return `${formatInt(minutes)} min`;
  return `${formatInt(minutes / 60)} h`;
}

export const speedText = (kph: number, units: Units): string =>
  units === "imperial" ? `${formatInt(kph / KM_PER_MILE)} mph` : `${formatInt(kph)} km/h`;

export const tempText = (celsius: number, units: Units): string =>
  units === "imperial" ? `${formatInt((celsius * 9) / 5 + 32)} °F` : `${formatInt(celsius)} °C`;

export const voltsText = (v: number): string => `${v.toFixed(1)} V`;

// "a", "a and b", "a, b and c"
export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const SMALL = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const countWord = (n: number): string => SMALL[n] ?? formatInt(n);

export const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);
