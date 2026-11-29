// How old a signed report is, for the verify page (issue #45). A pass proves the report is unchanged,
// not that the car is, so the age sits next to the result. Pure: no DOM, no Node APIs.

export const STALE_AFTER_DAYS = 7;

export type ReportAge = { days: number; text: string; stale: boolean };

const DAY_MS = 24 * 60 * 60 * 1000;

// Whole days between the scan and `now`. Null when the date can't be read.
export function reportAge(scannedAt: string, now: Date = new Date()): ReportAge | null {
  const scanned = Date.parse(scannedAt);
  if (Number.isNaN(scanned)) return null;
  // A scan "in the future" (a phone clock running behind the server) reads as today.
  const days = Math.max(0, Math.floor((now.getTime() - scanned) / DAY_MS));
  const when = days === 0 ? "Scanned today" : days === 1 ? "Scanned 1 day ago" : `Scanned ${days} days ago`;
  const stale = days > STALE_AFTER_DAYS;
  const text = stale
    ? `${when}. This report is over a week old, and the car may have changed since. Ask for a fresh scan.`
    : `${when}. The car may have changed since.`;
  return { days, text, stale };
}
