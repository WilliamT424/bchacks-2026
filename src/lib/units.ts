import { config } from "./config";

const KM_PER_MILE = 1.60934;

export function formatDistance(km: number): string {
  if (config.UNITS === "imperial") {
    const miles = km / KM_PER_MILE;
    return `${Math.round(miles)} miles`;
  }
  return `${km} km`;
}

export function toMiles(km: number): number {
  return km / KM_PER_MILE;
}

export function toKm(miles: number): number {
  return miles * KM_PER_MILE;
}