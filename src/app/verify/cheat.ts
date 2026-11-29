// The edits a visitor can make to a copy of the demo report on the "Check a copy" page. Pure.
import type { SignedReportPayload } from "@/lib/report/payload";

export type Edits = { odometer: string; removedCodes: string[] };

export const originalEdits = (payload: SignedReportPayload): Edits => ({
  odometer: String(payload.odometer.userKm),
  removedCodes: [],
});

export const reportCodes = (payload: SignedReportPayload): string[] => [
  ...new Set([...payload.dtcs.stored, ...payload.dtcs.pending, ...payload.dtcs.permanent]),
];

// The payload with the visitor's edits; the signature is left as it was.
export function editedPayload(payload: SignedReportPayload, edits: Edits): SignedReportPayload {
  const keep = (codes: string[]) => codes.filter((code) => !edits.removedCodes.includes(code));
  return {
    ...payload,
    odometer: { ...payload.odometer, userKm: Number(edits.odometer) },
    dtcs: { stored: keep(payload.dtcs.stored), pending: keep(payload.dtcs.pending), permanent: keep(payload.dtcs.permanent) },
  };
}
