// Recon estimate and trade-in offer (PLAN.md §15). Pure and isomorphic; all math in integer cents.
//
// Per finding: Expected = the selected causes (default: the top cause), Low = the cheapest candidate
// cause, High = the most expensive candidate cause. Candidates are the high/medium causes plus any
// selected ones (low-likelihood causes don't move the range unless selected). Diagnostic labor is
// added when the top cause isn't "high". Then shop supplies (a % of all labor) and the uncertainty
// reserve as their own lines.
import { z } from "zod/v4";
import type { Cause, Diagnosis, Finding } from "../ai/schemas";
import type { ValueEstimate } from "./value";

export type Money = { amount: number; currency: string };

// The subset of a PartsResult (PLAN.md §14.8) the estimate needs. Prices are per unit.
export type EstimatePart = {
  needKey: string;
  findingCode: string;
  causeId: string;
  partIndex: number;
  qty: number;
  partType: { name: string; laborDefault?: { low: number; high: number }; pseudo?: boolean };
  recommended: { price?: Money } | null;
  alternatives: Array<{ price?: Money }>;
};

// Per need: qty (0 removes it) and which offer to use (0 = recommended, 1.. = alternatives).
export type NeedOverride = { qty?: number; offerIndex?: number };

export type EstimateSettings = {
  laborRate: number;
  currency: string;
  shopSuppliesPct: number;
  diagHoursPerUnconfirmed: number;
  uncertaintyReserve: number;
  applyReserve: boolean;
};

export type EstimateInput = {
  diagnosis: Diagnosis;
  parts: EstimatePart[];
  // `${findingCode}:${causeId}`. Undefined → the top cause of each finding.
  selectedCauses?: string[];
  overrides?: Record<string, NeedOverride>;
  baseValue?: number | null;
  // Used only when baseValue is missing (the owner didn't enter one). Marks the trade-in as estimated.
  valueEstimate?: ValueEstimate | null;
  // Dealer-added repairs the scan can't see (tires, glass, paint), all-in amounts.
  manualLines?: Array<{ label: string; amount: number }>;
  settings: EstimateSettings;
};

export const EstimateLineSchema = z.object({
  findingCode: z.string(),
  label: z.string(),
  kind: z.enum(["parts", "labor", "diag", "supplies", "reserve", "manual"]),
  low: z.number(),
  expected: z.number(),
  high: z.number(),
  note: z.string().optional(),
});
export const EstimateSchema = z.object({
  currency: z.string(),
  laborRate: z.number(),
  lines: z.array(EstimateLineSchema),
  totals: z.object({ low: z.number(), expected: z.number(), high: z.number() }),
  tradeIn: z
    .object({
      base: z.number(),
      suggested: z.number(),
      deduction: z.number(),
      explanation: z.array(z.string()),
      // "estimated": the base value came from estimateVehicleValue(), not the owner. Absent = entered.
      baseSource: z.enum(["entered", "estimated"]).optional(),
      baseRange: z.object({ low: z.number(), high: z.number() }).optional(),
      baseNotes: z.array(z.string()).optional(),
    })
    .optional(),
});
export type EstimateLine = z.infer<typeof EstimateLineSchema>;
export type Estimate = z.infer<typeof EstimateSchema>;

export const causeKey = (findingCode: string, causeId: string) => `${findingCode}:${causeId}`;

// Default selection: the top cause of every finding (PLAN.md §14.10).
export function defaultSelectedCauses(diagnosis: Diagnosis): string[] {
  return diagnosis.findings.filter((f) => f.causes.length > 0).map((f) => causeKey(f.code, f.causes[0].id));
}

type Triple = { low: number; expected: number; high: number };
type CauseCost = { parts: Triple; laborHours: { low: number; high: number }; unpriced: string[] };

const cents = (amount: number) => Math.round(amount * 100);
const fromCents = (c: number) => c / 100;

function causeCost(f: Finding, cause: Cause, input: EstimateInput): CauseCost {
  const parts: Triple = { low: 0, expected: 0, high: 0 };
  const unpriced: string[] = [];
  const defaultHours = { low: 0, high: 0 };
  cause.parts.forEach((need, partIndex) => {
    const result = input.parts.find((p) => p.findingCode === f.code && p.causeId === cause.id && p.partIndex === partIndex);
    const override = result ? input.overrides?.[result.needKey] : undefined;
    const qty = override?.qty ?? result?.qty ?? need.qty;
    if (qty <= 0 || result?.partType.pseudo) return;
    if (result?.partType.laborDefault) {
      defaultHours.low += result.partType.laborDefault.low;
      defaultHours.high += result.partType.laborDefault.high;
    }
    const offers = result ? [result.recommended, ...result.alternatives] : [];
    const unitPrice = (o: { price?: Money } | null | undefined) =>
      o?.price && o.price.currency === input.settings.currency ? cents(o.price.amount) : null;
    const prices = offers.map(unitPrice).filter((p): p is number => p !== null);
    if (prices.length === 0) {
      unpriced.push(need.partType);
      return;
    }
    const chosen = unitPrice(offers[override?.offerIndex ?? 0]) ?? unitPrice(offers[0]) ?? Math.min(...prices);
    parts.low += Math.min(...prices) * qty;
    parts.high += Math.max(...prices) * qty;
    parts.expected += chosen * qty;
  });
  // AI labor hours win; when they're missing (KB fallback), use the part types' defaults.
  const laborHours = cause.laborHours.high > 0 ? cause.laborHours : defaultHours;
  return { parts, laborHours, unpriced };
}

function formatWhole(amountCents: number, currency: string): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(
    fromCents(amountCents),
  );
}

export function computeEstimate(input: EstimateInput): Estimate {
  const { settings } = input;
  const rate = cents(settings.laborRate);
  const selected = new Set(input.selectedCauses ?? defaultSelectedCauses(input.diagnosis));
  const lines: Array<Omit<EstimateLine, "low" | "expected" | "high"> & Triple> = [];
  const labor: Triple = { low: 0, expected: 0, high: 0 };
  const perFinding: Array<{ label: string; expected: number }> = [];

  for (const f of input.diagnosis.findings) {
    if (f.causes.length === 0) continue;
    const isSelected = (c: Cause) => selected.has(causeKey(f.code, c.id));
    let candidates = f.causes.filter((c) => c.likelihood !== "low" || isSelected(c));
    if (candidates.length === 0) candidates = f.causes;
    let expectedCauses = f.causes.filter(isSelected);
    if (expectedCauses.length === 0) expectedCauses = [f.causes[0]];

    const costs = new Map(f.causes.map((c) => [c, causeCost(f, c, input)]));
    const total = (c: Cause, side: "low" | "high") => {
      const k = costs.get(c)!;
      return k.parts[side] + Math.round(k.laborHours[side] * rate);
    };
    const lowCause = candidates.reduce((a, b) => (total(b, "low") < total(a, "low") ? b : a));
    const highCause = candidates.reduce((a, b) => (total(b, "high") > total(a, "high") ? b : a));

    const sum = (fn: (k: CauseCost) => number) => expectedCauses.reduce((acc, c) => acc + fn(costs.get(c)!), 0);
    const clamp = (t: Triple): Triple => ({ low: Math.min(t.low, t.expected), expected: t.expected, high: Math.max(t.high, t.expected) });

    const partsLine = clamp({
      low: costs.get(lowCause)!.parts.low,
      expected: sum((k) => k.parts.expected),
      high: costs.get(highCause)!.parts.high,
    });
    const laborLine = clamp({
      low: Math.round(costs.get(lowCause)!.laborHours.low * rate),
      expected: sum((k) => Math.round(((k.laborHours.low + k.laborHours.high) / 2) * rate)),
      high: Math.round(costs.get(highCause)!.laborHours.high * rate),
    });

    const unpriced = [...new Set([...expectedCauses, lowCause, highCause].flatMap((c) => costs.get(c)!.unpriced))];
    const scenarioNote =
      lowCause === highCause && expectedCauses.length === 1 && expectedCauses[0] === lowCause
        ? lowCause.title
        : `Low: ${lowCause.title} · Expected: ${expectedCauses.map((c) => c.title).join(" + ")} · High: ${highCause.title}`;
    const partsNote = [scenarioNote, unpriced.length ? `Parts price unknown: ${unpriced.join(", ")}` : ""]
      .filter(Boolean)
      .join(". ");

    if (partsLine.high > 0 || unpriced.length) {
      lines.push({ findingCode: f.code, label: `${f.code} parts`, kind: "parts", ...partsLine, note: partsNote });
    }
    if (laborLine.high > 0) {
      lines.push({ findingCode: f.code, label: `${f.code} labor`, kind: "labor", ...laborLine, note: scenarioNote });
    }
    let findingExpected = partsLine.expected + laborLine.expected;
    labor.low += laborLine.low;
    labor.expected += laborLine.expected;
    labor.high += laborLine.high;

    if (f.causes[0].likelihood !== "high") {
      const diag = Math.round(settings.diagHoursPerUnconfirmed * rate);
      lines.push({
        findingCode: f.code,
        label: `${f.code} diagnostic time`,
        kind: "diag",
        low: diag,
        expected: diag,
        high: diag,
        note: `${settings.diagHoursPerUnconfirmed} h to confirm the cause before repairing`,
      });
      labor.low += diag;
      labor.expected += diag;
      labor.high += diag;
      findingExpected += diag;
    }
    perFinding.push({ label: `${f.code} repair (${expectedCauses.map((c) => c.title.toLowerCase()).join(" + ")})`, expected: findingExpected });
  }

  // Manual lines are all-in amounts the dealer typed, so they don't add shop supplies. Each gets its own
  // findingCode so screens can key them; it never matches a real code.
  (input.manualLines ?? []).forEach((m, i) => {
    const amount = cents(m.amount);
    lines.push({ findingCode: `manual-${i + 1}`, label: m.label, kind: "manual", low: amount, expected: amount, high: amount, note: "Added by the appraiser" });
    perFinding.push({ label: m.label, expected: amount });
  });

  const pct = settings.shopSuppliesPct / 100;
  const supplies: Triple = { low: Math.round(labor.low * pct), expected: Math.round(labor.expected * pct), high: Math.round(labor.high * pct) };
  if (supplies.high > 0) {
    lines.push({ findingCode: "", label: "Shop supplies", kind: "supplies", ...supplies, note: `${settings.shopSuppliesPct}% of labor` });
  }
  const reserve = settings.applyReserve ? cents(settings.uncertaintyReserve) : 0;
  if (reserve > 0) {
    lines.push({
      findingCode: "",
      label: "Uncertainty reserve",
      kind: "reserve",
      low: reserve,
      expected: reserve,
      high: reserve,
      note: "Some self-tests haven't finished yet, so a problem could still show up",
    });
  }

  const totals = lines.reduce((t, l) => ({ low: t.low + l.low, expected: t.expected + l.expected, high: t.high + l.high }), {
    low: 0,
    expected: 0,
    high: 0,
  });

  const estimate: Estimate = {
    currency: settings.currency,
    laborRate: settings.laborRate,
    lines: lines.map((l) => ({ ...l, low: fromCents(l.low), expected: fromCents(l.expected), high: fromCents(l.high) })),
    totals: { low: fromCents(totals.low), expected: fromCents(totals.expected), high: fromCents(totals.high) },
  };

  const entered = input.baseValue !== undefined && input.baseValue !== null;
  const guess = !entered ? input.valueEstimate : null;
  if (entered || guess) {
    const base = cents(entered ? input.baseValue! : guess!.base);
    const suggested = Math.max(0, base - totals.expected);
    const deductions = [
      ...perFinding,
      { label: "Shop supplies", expected: supplies.expected },
      { label: "Reserve for self-tests that haven't finished yet", expected: reserve },
    ]
      .filter((d) => d.expected > 0)
      .sort((a, b) => b.expected - a.expected)
      .slice(0, 3)
      .map((d) => `${d.label}: about ${formatWhole(d.expected, settings.currency)}`);
    estimate.tradeIn = {
      base: fromCents(base),
      suggested: fromCents(suggested),
      deduction: fromCents(base - suggested),
      // Existing screens only render `explanation`, so an estimated base value is disclosed here too.
      explanation: guess
        ? [
            `Base value is a rough estimate (${formatWhole(cents(guess.low), settings.currency)} to ${formatWhole(cents(guess.high), settings.currency)}): ${guess.explanation[0]}, ${guess.explanation[1]}. Enter a real value to replace it.`,
            ...deductions,
          ]
        : deductions,
      ...(guess && { baseSource: "estimated" as const, baseRange: { low: guess.low, high: guess.high }, baseNotes: guess.explanation }),
    };
  }
  return estimate;
}
