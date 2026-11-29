"use client";
// Every signed scan of the car in this report, oldest first (issue #164).

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, Field, Loading, Notice, PageShell, Panel, Row, Rows, VinDisplay } from "@/components/ui";
import type { TimelineEntry } from "@/lib/report/timeline";
import type { Timeline } from "@/lib/report/timelineData";
import { CODE_STATUS } from "@/lib/rules/codeStatus";
import { odometerText } from "@/lib/rules/format";

type Answer = { timeline: Timeline | null; message: string | null };

const KINDS = ["stored", "pending", "permanent"] as const;

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

const CHANGES = [
  ["first", "Not in earlier scans"],
  ["again", "In an earlier scan, not the one before"],
  ["stayed", "Also in the scan before"],
  ["missing", "In the scan before, not in this one"],
] as const;

function Entry({ entry, current }: { entry: TimelineEntry; current: boolean }) {
  const { codes, changes, odometer, selfTests, units } = entry;
  const km = (value: number | null) => (value === null ? "Unavailable" : odometerText(value, units));
  const found = codes ? KINDS.flatMap((kind) => codes[kind]) : [];

  return (
    <Panel
      title={when(entry.scannedAt)}
      aside={current ? "This report" : undefined}
      note={entry.sameScan ? "Another signed report of the same scan as the one above." : undefined}
      flush
    >
      <dl className="ios-rows">
        <Field label="Odometer (from the car)" value={km(odometer.pidKm)} />
        <Field label="Odometer (typed in)" value={km(odometer.userKm)} />
        {codes === null && <Field label="Fault codes" value="Unavailable" />}
        {codes && found.length === 0 && <Field label="Fault codes" value="None reported" />}
        {codes &&
          KINDS.filter((kind) => codes[kind].length).map((kind) => (
            <Field key={kind} label={`${CODE_STATUS[kind].label} codes`} value={codes[kind].join(", ")} />
          ))}
        <Field label="Self-tests" value={selfTests ? `${selfTests.complete} finished, ${selfTests.incomplete} not` : "Unavailable"} />
        {!entry.scanComplete && <Field label="Scan" value="Incomplete" />}
        {changes &&
          CHANGES.filter(([key]) => changes[key].length).map(([key, label]) => (
            <div key={key} className="px-4 py-3">
              <dt className="text-[15px] leading-5 text-muted">{label}</dt>
              <dd className="tnum text-[17px]">{changes[key].join(", ")}</dd>
            </div>
          ))}
      </dl>
      <Rows>
        <Row href={`/verify/${entry.reportId}`} label="Check this report" />
      </Rows>
    </Panel>
  );
}

export default function HistoryPage() {
  const { reportId } = useParams<{ reportId: string }>();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<Answer>(`/reports/${encodeURIComponent(reportId)}/timeline`)
      .then(setAnswer)
      .catch((err) => setError(asFailure(err)));
  }, [reportId]);

  useEffect(load, [load]);

  const timeline = answer?.timeline;
  const car = timeline?.vehicle;

  return (
    <PageShell title="Scan history" back={{ href: `/verify/${reportId}`, label: "Report" }} subtitle="Signed scans of the same car on this server, oldest first.">
      {error && <ErrorState error={error} onRetry={load} />}
      {!answer && !error && <Loading label="Checking the signatures…" />}
      {answer?.message && <Notice tone="warn">{answer.message}</Notice>}
      {timeline && (
        <>
          {timeline.demo && <Notice tone="warn">Demo data: synthetic scans of a demo car, not a real vehicle.</Notice>}
          <Panel
            title={car ? `${car.year} ${car.make} ${car.model}` : "Vehicle not identified"}
            note="Only signed reports that pass the check are listed. A scan that was never signed is not here, and a change in codes does not say what was done to the car."
            flush
          >
            <dl className="ios-rows">
              <Field label="VIN read from the car" value={<VinDisplay vin={timeline.vin} />} />
              <Field label="Signed reports" value={timeline.entries.length} />
            </dl>
          </Panel>
          {timeline.entries.map((entry) => (
            <Entry key={entry.reportId} entry={entry} current={entry.reportId === reportId} />
          ))}
        </>
      )}
    </PageShell>
  );
}
