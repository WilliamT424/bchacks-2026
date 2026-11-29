"use client";

// PLAN.md §16.6 S6: the cost range, the dealer's suggested offer and the choice of causes.
import { Droplets, Hourglass, Package, PenLine, Stethoscope, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { formatWholeMoney } from "@/components/format";
import { ShareReport } from "@/components/ShareReport";
import {
  CodeChip,
  ErrorState,
  Field,
  IconTile,
  LikelihoodMeter,
  Loading,
  Notice,
  PageShell,
  Panel,
  Pill,
  primaryButton,
  Row,
  Rows,
  Spinner,
} from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { causeKey, defaultSelectedCauses, type EstimateLine } from "@/lib/estimate/estimate";
import { missingNeedKeys, toggleCause } from "./choices";
import { LaborRate } from "./LaborRate";

// An inset hairline above an element, like the separators between iOS list rows.
const hairline = "relative before:absolute before:right-0 before:top-0 before:h-[0.5px] before:bg-separator";
// Separators between the `Field` rows of a `<dl>` (`.ios-rows` only styles `<li>` rows).
const fieldRows = "[&>div+div]:relative [&>div+div]:before:absolute [&>div+div]:before:left-4 [&>div+div]:before:right-0 [&>div+div]:before:top-0 [&>div+div]:before:h-[0.5px] [&>div+div]:before:bg-separator";

const LINE_ICON: Record<EstimateLine["kind"], LucideIcon> = {
  parts: Package,
  labor: Wrench,
  diag: Stethoscope,
  supplies: Droplets,
  reserve: Hourglass,
  manual: PenLine,
};

/** Where the expected cost sits between low and high: a marker on a quiet track (not a slider). */
function RangeBar({ low, expected, high }: { low: number; expected: number; high: number }) {
  const at = high > low ? Math.min(100, Math.max(0, ((expected - low) / (high - low)) * 100)) : 50;
  return (
    <div aria-hidden className="relative mx-[7px] mt-6 h-1.5 rounded-full bg-fill-strong">
      <div className="absolute inset-y-0 left-0 rounded-full bg-accent-soft" style={{ width: `${at}%` }} />
      <div
        className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_0_3px_var(--surface)]"
        style={{ left: `${at}%` }}
      />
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
          <div className="rounded-lg bg-surface p-4">
            <p className="text-[17px]">There is no estimate yet. Look at the likely repairs first.</p>
            <Link href={back.href} className={`${primaryButton} mt-4 w-full`}>
              See likely repairs
            </Link>
          </div>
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

      <section aria-label="Expected repair cost" className="overflow-hidden rounded-lg bg-surface">
        <div className="px-4 pb-4 pt-3.5">
          <p className="flex min-h-6 items-center justify-between gap-3 text-[15px] font-medium text-muted">
            Expected repair cost
            {saving && (
              <span role="status" className="flex items-center gap-1.5 text-[13px]">
                <Spinner size={14} />
                Updating…
              </span>
            )}
          </p>
          <p className="font-rounded tnum mt-1 text-[40px] font-bold leading-[46px] tracking-[-0.02em]" aria-live="polite">
            {money(totals.expected)}
          </p>
          <RangeBar low={totals.low} expected={totals.expected} high={totals.high} />
          <p className="tnum mt-3 flex justify-between gap-3 text-[15px] text-muted">
            <span>Low {money(totals.low)}</span>
            <span>High {money(totals.high)}</span>
          </p>
        </div>
        <div className={`${hairline} before:left-4`}>
          <LaborRate key={estimate.laborRate} rate={estimate.laborRate} currency={estimate.currency} disabled={saving} onSave={saveRate} />
        </div>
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
          <dl className={fieldRows}>
            <Field label="Base value" value={money(tradeIn.base)} />
            <Field label="Repair deduction" value={`− ${money(tradeIn.deduction)}`} />
            <div className="flex min-h-[56px] items-center justify-between gap-4 px-4 py-3">
              <dt className="text-headline">Suggested offer</dt>
              <dd className="font-rounded tnum text-title2">{money(tradeIn.suggested)}</dd>
            </div>
          </dl>
        ) : (
          <p className="text-[17px] text-muted">No vehicle value was entered for this appraisal, so no offer is suggested.</p>
        )}
      </Panel>

      {diagnosis.findings.length > 0 && (
        <Panel title="Repairs to count" note="Each fault code keeps at least one cause." flush>
          <ul className="ios-rows">
            {diagnosis.findings.map((finding) => (
              <li key={finding.code}>
                <fieldset disabled={saving} className="px-4 pb-1 pt-3 disabled:opacity-60">
                  <legend className="float-left flex w-full items-start gap-2.5 py-1">
                    <CodeChip code={finding.code} />
                    <span className="pt-px text-headline">{finding.title}</span>
                  </legend>
                  {finding.causes.map((cause, i) => (
                    <label
                      key={cause.id}
                      className={`clear-left flex min-h-[52px] cursor-pointer items-center gap-3.5 ${i > 0 ? `${hairline} before:left-[38px]` : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="h-[22px] w-[22px] shrink-0 cursor-pointer accent-[var(--accent-fill)]"
                        checked={selected.includes(causeKey(finding.code, cause.id))}
                        onChange={() => {
                          const next = toggleCause(selected, finding.code, cause.id);
                          if (next !== selected) choose(next);
                        }}
                      />
                      <span className="min-w-0 flex-1 py-2.5">
                        <span className="block text-[17px] leading-[22px]">{cause.title}</span>
                        <span className="mt-1 block">
                          <LikelihoodMeter likelihood={cause.likelihood} />
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel
        title="Breakdown"
        flush={estimate.lines.length > 0}
        note={`Labor at ${money(estimate.laborRate)} per hour. Confirm each cause before ordering parts.`}
      >
        {estimate.lines.length === 0 ? (
          <p className="text-[17px] text-muted">Nothing to repair was found in the scan.</p>
        ) : (
          <Rows icons>
            {estimate.lines.map((line) => {
              const Icon = LINE_ICON[line.kind];
              return (
                <Row
                  key={`${line.findingCode}-${line.kind}`}
                  icon={
                    <IconTile color="var(--surface-3)">
                      <Icon size={18} aria-hidden />
                    </IconTile>
                  }
                  label={line.label}
                  detail={line.note}
                  value={
                    <span className="flex flex-col items-end">
                      <span className="font-semibold text-fg">{money(line.expected)}</span>
                      <span className="text-[13px] leading-[18px]">
                        {money(line.low)}–{money(line.high)}
                      </span>
                    </span>
                  }
                />
              );
            })}
            <li className="flex min-h-[56px] items-center justify-between gap-4 px-4 py-3 [--row-inset:16px]">
              <span className="text-headline">Expected total</span>
              <span className="font-rounded tnum text-title3">{money(totals.expected)}</span>
            </li>
          </Rows>
        )}
      </Panel>

      <ShareReport appraisalId={id} canShareOffer={Boolean(tradeIn)} />
    </PageShell>
  );
}
