"use client";
// The appraisal's signed report: the one already issued, and a way to issue it. Held by the findings screen so its
// bottom toolbar and the report panel say the same thing (issue #129).
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { handedOver } from "@/components/kiosk";

export type Issued = { reportId: string; url: string; payload: unknown; signature: string; kid: string };

export function useSignedReport(appraisalId: string, version: string | undefined) {
  // undefined until the server has said whether one exists.
  const [report, setReport] = useState<Issued | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);

  useEffect(() => {
    if (!version) return;
    let cancelled = false;
    api<{ report: Issued | null }>(`/appraisals/${appraisalId}/report`)
      .then((r) => !cancelled && setReport(r.report))
      // Signing still works if the lookup failed.
      .catch(() => !cancelled && setReport(null));
    return () => {
      cancelled = true;
    };
  }, [appraisalId, version]);

  const create = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setReport(await api<Issued>(`/appraisals/${appraisalId}/report`, "POST", {}));
      handedOver();
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setBusy(false);
    }
  }, [appraisalId]);

  return { appraisalId, report, busy, error, create };
}

export type SignedReportState = ReturnType<typeof useSignedReport>;
