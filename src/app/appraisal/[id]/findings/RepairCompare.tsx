"use client";
// Offers to compare this scan with an earlier signed report of the same car (issue #115). Shown only when there is one.
import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/components/api";
import { appraisalDate } from "@/components/appraisalDate";
import { IconTile, Panel, Row, Rows } from "@/components/ui";

type Earlier = { reportId: string; scannedAt: string; codeCount: number };

export function RepairCompare({ appraisalId, reportId }: { appraisalId: string; reportId: string }) {
  const [earlier, setEarlier] = useState<Earlier[]>([]);

  useEffect(() => {
    let cancelled = false;
    setEarlier([]);
    api<{ reports: Earlier[] }>(`/appraisals/${appraisalId}/earlier-reports`)
      // An extra: if the lookup fails, the findings screen is unchanged.
      .then((r) => !cancelled && setEarlier(r.reports ?? []))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appraisalId, reportId]);

  if (earlier.length === 0) return null;
  return (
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
  );
}
