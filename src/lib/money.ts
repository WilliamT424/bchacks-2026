import { config } from "./config";

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatMoney(amount: number, currency = config.CURRENCY): string {
  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return formatter.format(amount);
}

export function addCents(a: number, b: number): number {
  return a + b;
}

export function multiplyCents(cents: number, factor: number): number {
  return Math.round(cents * factor);
}