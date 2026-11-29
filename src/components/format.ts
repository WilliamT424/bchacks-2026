// Display and form formatting for client pages. Pure: no server config, so units and currency are passed in.
import { formatInt, KM_PER_MILE } from "@/lib/rules/format";
import type { Units } from "@/lib/rules/types";

export type DistanceUnit = "km" | "mi";

// The server stores whole kilometres whatever the dealer typed.
export const odometerToKm = (value: number, unit: DistanceUnit): number => Math.round(unit === "mi" ? value * KM_PER_MILE : value);

const money = (amount: number, currency: string, digits: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    amount,
  );

export const formatPrice = (amount: number, currency: string): string => money(amount, currency, 2);
// Estimates are shown in whole currency units (PLAN.md §15.4).
export const formatWholeMoney = (amount: number, currency: string): string => money(amount, currency, 0);

export const speedText = (kph: number, units: Units): string =>
  units === "imperial" ? `${formatInt(kph / KM_PER_MILE)} mph` : `${formatInt(kph)} km/h`;

export const tempText = (celsius: number, units: Units): string =>
  units === "imperial" ? `${formatInt((celsius * 9) / 5 + 32)} °F` : `${formatInt(celsius)} °C`;
