// Display and form formatting for client pages. Pure: no server config, so units and currency are passed in.
import { KM_PER_MILE } from "@/lib/rules/format";

export { speedText, tempText } from "@/lib/rules/format";

export type DistanceUnit = "km" | "mi";

// The server stores whole kilometres whatever the dealer typed.
export const odometerToKm = (value: number, unit: DistanceUnit): number => Math.round(unit === "mi" ? value * KM_PER_MILE : value);

const money = (amount: number, currency: string, digits: number, locale = "en-US") =>
  new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    amount,
  );

export const formatPrice = (amount: number, currency: string, locale?: string): string => money(amount, currency, 2, locale);
// Estimates are shown in whole currency units (PLAN.md §15.4).
export const formatWholeMoney = (amount: number, currency: string, locale?: string): string => money(amount, currency, 0, locale);
