"use client";

// PLAN.md §16.6 S6: the cost range, the dealer's suggested offer and the choice of causes.
import { Package } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { formatWholeMoney } from "@/components/format";
import { ShareReport } from "@/components/ShareReport";
import { CodeChip, ErrorState, Field, LikelihoodMeter, Loading, Notice, PageShell, Panel, Pill, primaryButton, Row, Rows, Spinner } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { causeKey, defaultSelectedCauses } from "@/lib/estimate/estimate";
import { missingNeedKeys, toggleCause } from "./choices";
import { LaborRate } from "./LaborRate";

/** Where the expected cost sits between low and high, as a marker on a track. */
function RangeBar({ low, expected, high }: { low: number; expected: number; high: number }) {
  const at = high > low ? Math.min(100, Math.max(0, ((expected - low) / (high - low)) * 100)) : 50;
  return (
    <div aria-hidden className="relative mt-4 h-1.5 rounded-full bg-line">
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${at}%`, background: "color-mix(in srgb, var(--peach) 45%, transparent)" }} />
      <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-peach" style={{ left: `${at}%` }} />
    </div>
  );
}

export default function EstimatePage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Appraisal | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api<Appraisal>(`/appraisals/${id}`)
      .then(setData)
      .catch((err) => setError(asFailure(err)));
  }, [id]);

  useEffect(load, [load]);

  const back = { href: `/appraisal/${id}/diagnosis`, label: "Repairs" };
  const estimate = data?.estimate;
  const diagnosis = data?.diagnosis?.diagnosis;

  if (!data || !estimate || !diagnosis) {
    return (
      <PageShell steps={{ appraisalId: id, current: "estimate" }} title="Repair estimate" back={back}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !data ? (
          <Loading label="Loading the estimate…" />
        ) : (
          <>
            <p className="text-muted">There is no estimate yet. Look at the likely repairs first.</p>
            <Link href={back.href} className={`${primaryButton} w-full`}>
              See likely repairs
            </Link>
          </>
        )}
      </PageShell>
    );
  }

  const selected = data.selection?.selectedCauses ?? defaultSelectedCauses(diagnosis);
  const money = (amount: number) => formatWholeMoney(amount, estimate.currency);
  const demoPrices = data.parts?.some((p) => [p.recommended, ...p.alternatives].some((o) => o?.source === "mock"));
  const { totals, tradeIn } = estimate;

  async function choose(next: string[]) {
    if (!data || !diagnosis) return;
    setSaving(true);
    setError(null);
    try {
      await api(`/appraisals/${id}/selection`, "PUT", { ...data.selection, selectedCauses: next });
      const needKeys = missingNeedKeys(diagnosis, next, data.parts ?? []);
      if (needKeys.length > 0) await api(`/appraisals/${id}/parts`, "POST", { needKeys });
    } catch (err) {
      setError(asFailure(err));
    }
    // Show what the server holds, whether or not every step worked.
    try {
      setData(await api<Appraisal>(`/appraisals/${id}`));
    } catch (err) {
      setError(asFailure(err));
    }
    setSaving(false);
  }

  async function saveRate(laborRate: number) {
    setSaving(true);
    setError(null);
    try {
      await api(`/appraisals/${id}/selection`, "PUT", { ...data?.selection, selectedCauses: selected, laborRate });
      setData(await api<Appraisal>(`/appraisals/${id}`));
    } catch (err) {
      setError(asFailure(err));
    }
    setSaving(false);
  }

  return (
    <PageShell steps={{ appraisalId: id, current: "estimate" }}
      title="Repair estimate"
      back={back}
      footer={
        <Link href={`/appraisal/${id}/order`} className={primaryButton}>
          <Package size={20} aria-hidden />
          Parts order
        </Link>
      }
    >
      {(demoPrices || data.diagnosis?.notice) && (
        <div className="space-y-2">
          {demoPrices && <Notice tone="warn">Parts prices are demo data, not real listings.</Notice>}
          {data.diagnosis?.notice && <Notice tone="info">{data.diagnosis.notice}</Notice>}
        </div>
      )}
      {error && <ErrorState error={error} />}

      <section aria-label="Expected repair cost" className="overflow-hidden rounded-md border border-separator bg-surface shadow-card">
        <div className="p-4">
          <p className="flex items-center justify-between gap-3 text-[13px] font-medium text-muted">
            Expected repair cost
            {saving && (
              <span role="status" className="flex items-center gap-1.5">
                <Spinner size={14} />
                Updating…
              </span>
            )}
          </p>
          <p className="tnum mt-1 text-[40px] font-bold leading-none tracking-tight text-peach" aria-live="polite">
            {money(totals.expected)}
          </p>
          <RangeBar low={totals.low} expected={totals.expected} high={totals.high} />
          <p className="tnum mt-2 flex justify-between text-[13px] text-muted">
            <span>Low {money(totals.low)}</span>
            <span>High {money(totals.high)}</span>
          </p>
        </div>
        <LaborRate key={estimate.laborRate} rate={estimate.laborRate} currency={estimate.currency} disabled={saving} onSave={saveRate} />
      </section>

      <Panel
        title="Suggested offer"
        aside={<Pill tone="warn">Dealer only</Pill>}
        flush={Boolean(tradeIn)}
        note={
          tradeIn && tradeIn.explanation.length > 0 ? (
            <ul className="list-disc space-y-1 pl-4 marker:text-faint">
              {tradeIn.explanation.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : undefined
        }
      >
        {tradeIn ? (
          <dl className="divide-y divide-separator">
            <Field label="Base value" value={money(tradeIn.base)} />
            <Field label="Repair deduction" value={`− ${money(tradeIn.deduction)}`} />
            <div className="flex items-baseline justify-between gap-4 px-4 py-3">
              <dt className="font-semibold">Suggested offer</dt>
              <dd className="tnum text-xl font-bold">{money(tradeIn.suggested)}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-muted">No vehicle value was entered for this appraisal, so no offer is suggested.</p>
        )}
      </Panel>

      {diagnosis.findings.length > 0 && (
        <Panel title="Repairs to count" note="Each fault code keeps at least one cause." flush>
          <div className="divide-y divide-separator">
            {diagnosis.findings.map((finding) => (
              <fieldset key={finding.code} disabled={saving} className="px-4 py-3 disabled:opacity-60">
                <legend className="float-left mb-1 flex w-full items-center gap-2 pt-1">
                  <CodeChip code={finding.code} />
                  <span className="text-[15px] font-semibold">{finding.title}</span>
                </legend>
                {finding.causes.map((cause) => (
                  <label key={cause.id} className="clear-left flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-[var(--peach)]"
                      checked={selected.includes(causeKey(finding.code, cause.id))}
                      onChange={() => {
                        const next = toggleCause(selected, finding.code, cause.id);
                        if (next !== selected) choose(next);
                      }}
                    />
                    <span className="min-w-0 flex-1 py-1.5">
                      <span className="block">{cause.title}</span>
                      <LikelihoodMeter likelihood={cause.likelihood} />
                    </span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </Panel>
      )}

      <Panel
        title="Breakdown"
        flush={estimate.lines.length > 0}
        note={`Labor at ${money(estimate.laborRate)} per hour. Confirm each cause before ordering parts.`}
      >
        {estimate.lines.length === 0 ? (
          <p className="text-muted">Nothing to repair was found in the scan.</p>
        ) : (
          <Rows>
            {estimate.lines.map((line) => (
              <Row
                key={`${line.findingCode}-${line.kind}`}
                label={<span className="font-semibold">{line.label}</span>}
                detail={line.note}
                value={
                  <span className="flex flex-col items-end">
                    <span className="font-semibold text-fg">{money(line.expected)}</span>
                    <span className="text-[13px]">
                      {money(line.low)}–{money(line.high)}
                    </span>
                  </span>
                }
              />
            ))}
            <li className="flex items-baseline justify-between gap-4 px-4 py-3">
              <span className="font-semibold">Expected total</span>
              <span className="tnum font-bold">{money(totals.expected)}</span>
            </li>
          </Rows>
        )}
      </Panel>

      <ShareReport appraisalId={id} canShareOffer={Boolean(tradeIn)} />
    </PageShell>
  );
}
