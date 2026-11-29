"use client";
// Compares this appraisal with its earlier signed reports. Offers to compare this scan with an earlier signed report of the same car (issue #115). Shown only when there is one.
import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { appraisalDate } from "@/components/appraisalDate";
import { HandoverCheck } from "@/components/HandoverCheck";
import { IconTile, Panel, Row, Rows } from "@/components/ui";
import type { ScanResult } from "@/lib/scan/types";

type Earlier = { reportId: string; scannedAt: string; codeCount: number };

type Handover = { reportId: string; scannedAt: string };

export function RepairCompare({ appraisalId, reportId, scan }: { appraisalId: string; reportId: string | null; scan: ScanResult }) {
  const [earlier, setEarlier] = useState<Earlier[]>([]);
  const [handover, setHandover] = useState<Handover | null>(null);

  useEffect(() => {
    let cancelled = false;
    setEarlier([]);
    setHandover(null);
    api<{ reports: Earlier[]; handover: Handover | null }>(`/appraisals/${appraisalId}/earlier-reports`)
      // An extra: if the lookup fails, the findings screen is unchanged.
      .then((r) => {
        if (cancelled) return;
        setEarlier(r.reports ?? []);
        setHandover(r.handover ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appraisalId, reportId, scan.finishedAt]);

  return (
    <>
      {handover && (
        <HandoverCheck
          key={`${handover.reportId}-${scan.finishedAt}`}
          reportId={handover.reportId}
          against={{ scan }}
          title="Handover check"
          buttonLabel={`Compare with the report of ${appraisalDate(handover.scannedAt)}`}
          note="You scanned again after signing. This lists what changed since that signed report."
        />
      )}
      {reportId && earlier.length > 0 && (
        <Panel title="Before and after" note="Compares this signed scan with an earlier one of the same car. Share the page it opens." flush>
          <Rows icons>
            {earlier.map((report) => (
              <Row
                key={report.reportId}
                href={`/verify/${reportId}?before=${report.reportId}&from=${appraisalId}`}
                icon={
                  <IconTile>
                    <History size={18} aria-hidden />
                  </IconTile>
                }
                label={`Compare with ${appraisalDate(report.scannedAt)}`}
                detail={`${report.codeCount} fault ${report.codeCount === 1 ? "code" : "codes"} then`}
              />
            ))}
          </Rows>
        </Panel>
      )}
    </>
  );
}
