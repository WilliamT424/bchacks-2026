"use client";

// PLAN.md §16.6 S6: the cost range, the dealer's suggested offer and the choice of causes.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { formatWholeMoney } from "@/components/format";
import { ShareReport } from "@/components/ShareReport";
import { ErrorState, Loading, PageShell, Panel, primaryButton, Stat } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { causeKey, defaultSelectedCauses } from "@/lib/estimate/estimate";
import { missingNeedKeys, toggleCause } from "./choices";
import { LaborRate } from "./LaborRate";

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

  const back = { href: `/appraisal/${id}/diagnosis`, label: "DIAGNOSIS" };
  const estimate = data?.estimate;
  const diagnosis = data?.diagnosis?.diagnosis;

  if (!data || !estimate || !diagnosis) {
    return (
      <PageShell steps={{ appraisalId: id, current: "estimate" }} eyebrow="ESTIMATE" title="REPAIR ESTIMATE" back={back}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !data ? (
          <Loading label="LOADING ESTIMATE..." />
        ) : (
          <>
            <p>There is no estimate yet. Look at the likely repairs first.</p>
            <Link href={back.href} className={primaryButton}>
              SEE LIKELY REPAIRS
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
    <PageShell steps={{ appraisalId: id, current: "estimate" }} eyebrow="ESTIMATE" title="REPAIR ESTIMATE" back={back}>
      {demoPrices && <p className="text-sm font-semibold text-[var(--warn)]">Parts prices are demo data, not real listings.</p>}
      {data.diagnosis?.notice && <p className="text-sm text-[var(--warn)]">{data.diagnosis.notice}</p>}
      {error && <ErrorState error={error} />}

      <Panel>
        <p className="font-mono-code text-xs tracking-wider text-[var(--text-muted)]">EXPECTED REPAIR COST</p>
        <p className="font-silkscreen mt-2 text-4xl text-[var(--peach)]" aria-live="polite">
          {money(totals.expected)}
        </p>
        <p className="mt-2 font-mono-code text-sm">
          Range {money(totals.low)} – {money(totals.high)} {estimate.currency}
        </p>
        {saving && <Loading label="UPDATING..." />}
        <LaborRate key={estimate.laborRate} rate={estimate.laborRate} currency={estimate.currency} disabled={saving} onSave={saveRate} />
      </Panel>

      <Panel title="Suggested offer">
        <p className="mb-3 font-mono-code text-xs text-[var(--warn)]">DEALER ONLY</p>
        {tradeIn ? (
          <>
            <dl className="grid gap-3 sm:grid-cols-3">
              <Stat label="BASE VALUE" value={money(tradeIn.base)} />
              <Stat label="DEDUCTION" value={money(tradeIn.deduction)} />
              <Stat label="SUGGESTED OFFER" value={money(tradeIn.suggested)} />
            </dl>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[var(--text-muted)]">
              {tradeIn.explanation.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-[var(--text-muted)]">No vehicle value was entered for this appraisal, so no offer is suggested.</p>
        )}
      </Panel>

      {diagnosis.findings.length > 0 && (
        <Panel title="Repairs to count">
          {diagnosis.findings.map((finding) => (
            <fieldset key={finding.code} disabled={saving} className="mb-4 last:mb-0">
              <legend className="mb-1 font-mono-code text-sm font-bold">
                {finding.code} {finding.title}
              </legend>
              {finding.causes.map((cause) => (
                <label key={cause.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0 accent-[var(--peach)]"
                    checked={selected.includes(causeKey(finding.code, cause.id))}
                    onChange={() => {
                      const next = toggleCause(selected, finding.code, cause.id);
                      if (next !== selected) choose(next);
                    }}
                  />
                  <span>
                    {cause.title} <span className="text-[var(--text-muted)]">({cause.likelihood} likelihood)</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          <p className="mt-3 text-xs text-[var(--text-muted)]">Each fault code keeps at least one cause.</p>
        </Panel>
      )}

      <Panel title="Breakdown">
        {estimate.lines.length === 0 ? (
          <p className="text-[var(--text-muted)]">Nothing to repair was found in the scan.</p>
        ) : (
          <ul className="space-y-3">
            {estimate.lines.map((line) => (
              <li key={`${line.findingCode}-${line.kind}`} className="border-b border-[var(--border)] pb-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">{line.label}</span>
                  <span className="whitespace-nowrap font-mono-code font-bold">{money(line.expected)}</span>
                </div>
                <p className="font-mono-code text-xs text-[var(--text-muted)]">
                  {money(line.low)} – {money(line.high)}
                </p>
                {line.note && <p className="mt-1 text-xs text-[var(--text-muted)]">{line.note}</p>}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-[var(--text-muted)]">
          Labor rate {money(estimate.laborRate)} per hour. Confirm each cause before ordering parts.
        </p>
      </Panel>

      <Link href={`/appraisal/${id}/order`} className={`${primaryButton} w-full`}>
        PARTS ORDER →
      </Link>
      <ShareReport appraisalId={id} canShareOffer={Boolean(tradeIn)} />
    </PageShell>
  );
}
