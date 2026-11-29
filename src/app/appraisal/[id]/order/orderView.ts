// Parts order screen logic (PLAN.md §16.6 S7): quantity changes, removed lines and the text copy. Pure.
import { formatPrice } from "@/components/format";
import type { Diagnosis } from "@/lib/ai/schemas";
import { causeKey } from "@/lib/estimate/estimate";
import type { Order, OrderLine } from "@/lib/order/order";
import type { Selection } from "@/lib/order/selection";
import { listNeeds } from "@/lib/parts/needs";

type Overrides = Selection["orderOverrides"];

export const FITMENT = { confirmed: "Fitment confirmed", likely: "Likely fits", check: "Check fitment" } as const;
export const KIND = {
  oem: "OEM",
  aftermarket: "Aftermarket",
  remanufactured: "Remanufactured",
  used: "Used",
  unknown: "Type unknown",
} as const;

export const fitmentBanner = (vin: string | null | undefined): string =>
  vin
    ? `Verify fitment with VIN ${vin} before ordering.`
    : "The VIN was not read. Verify fitment against the VIN on the car before ordering.";

export const partName = (line: { partType: string; position?: string }): string =>
  [line.partType, line.position].filter(Boolean).join(" · ");

export const hasDemoData = (order: Order): boolean => order.groups.some((g) => g.lines.some((l) => l.source === "mock"));

// Quantity 0 takes the line off the order; any offer choice is kept.
export function withQty(overrides: Overrides, needKey: string, qty: number): Overrides {
  return { ...overrides, [needKey]: { ...overrides[needKey], qty: Math.min(99, Math.max(0, qty)) } };
}

// Drops the quantity override, so the line returns with the quantity the diagnosis asked for.
export function restored(overrides: Overrides, needKey: string): Overrides {
  const next = { ...overrides };
  const offerIndex = next[needKey]?.offerIndex;
  if (offerIndex === undefined) delete next[needKey];
  else next[needKey] = { offerIndex };
  return next;
}

// Parts of the selected causes that the dealer took off the order.
export function removedParts(diagnosis: Diagnosis, selected: string[], overrides: Overrides) {
  return listNeeds(diagnosis)
    .filter((n) => selected.includes(causeKey(n.findingCode, n.causeId)) && overrides[n.needKey]?.qty === 0)
    .map((n) => ({
      needKey: n.needKey,
      label: partName({ partType: n.taxonomyMatch ? n.partType.name : n.aiPartType, position: n.position }),
    }));
}

// A brand that only repeats the type ("OEM · OEM") is left out.
export const brandText = (brand: string | undefined, kind: keyof typeof KIND | undefined): string | undefined =>
  brand && kind && brand.toLowerCase() === KIND[kind].toLowerCase() ? undefined : brand;

function textLine(line: OrderLine, money: (amount: number) => string): string[] {
  const price =
    line.unitPrice === null || line.extPrice === null ? "no price" : `${money(line.unitPrice)} each = ${money(line.extPrice)}`;
  const details = [
    brandText(line.brand, line.kind),
    line.partNumber && `Part # ${line.partNumber}`,
    line.kind && KIND[line.kind],
    line.fitment && FITMENT[line.fitment],
  ]
    .filter(Boolean)
    .join(" · ");
  const head = `${line.line}. ${partName(line)} × ${line.qty} (${line.findingCode}): ${price}`;
  return details ? [head, `   ${details}`] : [head];
}

// The order as plain text, to paste into a message to the parts counter.
export function orderToText(order: Order, vin: string | null | undefined, vehicle: string | null): string {
  const money = (amount: number) => formatPrice(amount, order.currency);
  const out = ["PARTS ORDER", ...(vehicle ? [vehicle] : []), `VIN: ${vin ?? "not read"}`];
  if (hasDemoData(order)) out.push("DEMO DATA: prices and part numbers are not real listings.");
  for (const group of order.groups) {
    out.push("", group.supplier, ...group.lines.flatMap((line) => textLine(line, money)));
  }
  out.push("", `Total of priced parts: ${money(order.total)} ${order.currency}`);
  if (order.unpricedCount > 0) out.push(`Parts without a price: ${order.unpricedCount}`);
  out.push(fitmentBanner(vin));
  return out.join("\n");
}
