"use client";

// The packet a buyer can hand a mechanic (issue #163): printed or saved as a PDF from the phone.
import { Printer } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { CodeStatusKey } from "@/components/CodeStatusKey";
import { ReadOnlyNote } from "@/components/ReadOnlyNote";
import { SaveAsPdf } from "@/components/SaveAsPdf";
import { ErrorState, Field, Loading, Notice, PageShell, Panel, primaryButton, VinDisplay } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { buildHandoff } from "@/lib/report/handoff";
import type { Units } from "@/lib/rules/types";

type Data = { appraisal: Appraisal & { units: Units }; reportId: string | null };

function Lines({ items }: { items: string[] }) {
  return (
    <ul className="ios-rows">
      {items.map((item) => (
        <li key={item} className="px-4 py-3 text-[17px] leading-[22px]">
          {item}
        </li>
      ))}
    </ul>
  );
}

export default function HandoffPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([
      api<Data["appraisal"]>(`/appraisals/${id}`),
      api<{ report: { reportId: string } | null }>(`/appraisals/${id}/report`),
    ])
      // A packet that silently lost its signed report would be worse than an error with a retry.
      .then(([appraisal, signed]) => setData({ appraisal, reportId: signed.report?.reportId ?? null }))
      .catch((err) => setError(asFailure(err)));
  }, [id]);

  useEffect(load, [load]);

  const back = { href: `/appraisal/${id}/findings`, label: "Findings" };
  const scan = data?.appraisal.scan;

  if (!data || !scan) {
    return (
      <PageShell title="Inspection packet" back={back}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : data ? (
          <Notice tone="warn">Scan the car first. The packet is built from a scan.</Notice>
        ) : (
          <Loading label="Building the packet…" />
        )}
      </PageShell>
    );
  }

  const { units, vehicle, redFlags, recalls } = data.appraisal;
  const packet = buildHandoff({ scan, units, vehicle, redFlags: redFlags ?? [], recalls });

  return (
    <PageShell
      title="Inspection packet"
      subtitle={`For a mechanic. Scanned ${new Date(packet.capturedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.`}
      back={back}
    >
      {packet.demo && <Notice tone="warn">Demo data: a synthetic scan of a demo car, not a real vehicle.</Notice>}
      <ReadOnlyNote />

      {data.reportId ? (
        <section aria-label="Signed report" className="space-y-2">
          <SaveAsPdf reportId={data.reportId} />
          <p className="px-4 text-[13px] leading-[18px] text-muted print:hidden">
            A signed report of this scan exists. It covers the codes, self-tests, reset history and warnings.{" "}
            <a className="text-accent underline underline-offset-2" href={`/verify/${data.reportId}`}>
              Check it
            </a>
          </p>
        </section>
      ) : (
        <section aria-label="Signed report" className="space-y-2">
          <button type="button" onClick={() => window.print()} className={`${primaryButton} w-full print:hidden`}>
            <Printer size={20} aria-hidden />
            Print or save as PDF
          </button>
          <Notice tone="info">This scan has no signed report, so a copy of this packet can&apos;t be checked. Sign it on the findings screen first.</Notice>
        </section>
      )}

      {packet.measured.map((section) => (
        <Panel key={section.title} title={section.title} note={section.note} flush>
          <dl className="ios-rows">
            {section.rows.map((row, i) => (
              <Field
                key={`${row.label}-${i}`}
                label={row.label}
                value={row.label.startsWith("VIN") && row.value.length === 17 ? <VinDisplay vin={row.value} /> : row.value}
              />
            ))}
          </dl>
        </Panel>
      ))}

      <CodeStatusKey kinds={packet.codeStatuses} />

      <Panel title="What the app noticed" note="Interpretations of the readings above, not a diagnosis. A code is a symptom." flush>
        <Lines items={packet.interpretations.length ? packet.interpretations : ["No warnings from this scan."]} />
      </Panel>

      <Panel title="Recalls" note={packet.recalls.note} flush={packet.recalls.items.length > 0}>
        {packet.recalls.items.length === 0 ? (
          <p className="text-muted">None to show.</p>
        ) : (
          <ul className="ios-rows">
            {packet.recalls.items.map((r) => (
              <li key={r.title} className="px-4 py-3">
                <p className="text-headline">{r.title}</p>
                <p className="mt-0.5 text-[15px] leading-5 text-muted">{r.summary}</p>
                <p className="mt-1 text-[13px] leading-[18px] text-muted">Source: {r.source}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Questions for the mechanic" flush>
        <Lines items={packet.questions} />
      </Panel>
    </PageShell>
  );
}
