// Recomputes the estimate and parts order from an appraisal's diagnosis, parts and selection.
// Used by PUT selection and after a parts lookup, so the stored numbers never go stale.
import "server-only";
import { config } from "@/lib/config";
import type { Appraisal } from "@/lib/db/appraisals";
import { computeEstimate, defaultSelectedCauses, type Estimate } from "@/lib/estimate/estimate";
import { estimateVehicleValue } from "@/lib/estimate/value";
import { buildOrder, type Order } from "@/lib/order/order";
import type { Selection } from "@/lib/order/selection";

// §15.1: the reserve applies when the memory was reset recently or self-tests are unfinished.
const RESERVE_FLAGS = new Set(["RF-CLEARED-RECENT", "RF-MONITORS-INCOMPLETE"]);

export function currentSelection(appraisal: Appraisal): Selection {
  if (appraisal.selection) return appraisal.selection;
  return {
    selectedCauses: appraisal.diagnosis ? defaultSelectedCauses(appraisal.diagnosis.diagnosis) : [],
    orderOverrides: {},
  };
}

export function recompute(appraisal: Appraisal, selection: Selection): { estimate: Estimate; order: Order } | null {
  if (!appraisal.diagnosis) return null;
  const diagnosis = appraisal.diagnosis.diagnosis;
  const parts = appraisal.parts ?? [];
  const applyReserve = selection.includeReserve ?? (appraisal.redFlags ?? []).some((f) => RESERVE_FLAGS.has(f.id));
  const estimate = computeEstimate({
    diagnosis,
    parts,
    selectedCauses: selection.selectedCauses,
    overrides: selection.orderOverrides,
    manualLines: selection.manualLines,
    baseValue: appraisal.baseValueCents === null ? null : appraisal.baseValueCents / 100,
    // No value entered: fall back to a rough estimate from the decoded vehicle and the odometer (issue #17).
    valueEstimate: appraisal.vehicle
      ? estimateVehicleValue({ vehicle: appraisal.vehicle, odometerKm: appraisal.userOdometerKm, currency: config.CURRENCY })
      : null,
    settings: {
      laborRate: selection.laborRate ?? config.LABOR_RATE,
      currency: config.CURRENCY,
      shopSuppliesPct: config.SHOP_SUPPLIES_PCT,
      diagHoursPerUnconfirmed: config.DIAG_HOURS_PER_UNCONFIRMED,
      uncertaintyReserve: config.UNCERTAINTY_RESERVE,
      applyReserve,
    },
  });
  const order = buildOrder({
    diagnosis,
    parts,
    selectedCauses: selection.selectedCauses,
    overrides: selection.orderOverrides,
    currency: config.CURRENCY,
  });
  return { estimate, order };
}
