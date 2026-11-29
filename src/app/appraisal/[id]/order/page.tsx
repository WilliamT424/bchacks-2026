"use client";

// PLAN.md §16.6 S7: the parts order, grouped by supplier, with CSV, print and copy. Quantity changes are
// saved on the server, so the estimate and the CSV always match this screen.
import { ExternalLink, Info, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { formatPrice } from "@/components/format";
import { ErrorState, Loading, PageShell, Panel, primaryButton, secondaryButton } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { defaultSelectedCauses } from "@/lib/estimate/estimate";
import type { OrderLine } from "@/lib/order/order";
import type { Selection } from "@/lib/order/selection";
import { FITMENT, fitmentBanner, hasDemoData, KIND, orderToText, partName, removedParts, restored, withQty } from "./orderView";
import { PrintSheet } from "./PrintSheet";

const stepper = `${secondaryButton} min-w-12`;

function Line({ line, disabled, onQty }: { line: OrderLine; disabled: boolean; onQty: (qty: number) => void }) {
  const name = partName(line);
  const money = (amount: number) => formatPrice(amount, line.currency);
  return (
    <li className="border-t border-[var(--border)] pt-3 text-sm">
      <div className="flex justify-between gap-3">
        <span className="font-semibold">{name}</span>
        <span className="whitespace-nowrap font-mono-code font-bold">
          {line.extPrice === null ? "No price" : money(line.extPrice)}
        </span>
      </div>
      <p className="mt-1 break-words text-xs text-[var(--text-muted)]">
        {line.partNumber && (
          <>
            Part # <span className="font-mono-code">{line.partNumber}</span> ·{" "}
          </>
        )}
        {[line.brand, line.kind && KIND[line.kind], line.findingCode].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-1 text-xs text-[var(--text-muted)]">{FITMENT[line.fitment ?? "check"]}</p>
      {line.source === "mock" && <p className="mt-1 font-mono-code text-xs font-bold text-[var(--warn)]">DEMO DATA</p>}
      {line.notes.map((note) => (
        <p key={note} className="mt-1 text-xs text-[var(--text-muted)]">
          {note}
        </p>
      ))}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={stepper}
          disabled={disabled || line.qty <= 1}
          onClick={() => onQty(line.qty - 1)}
          aria-label={`One fewer: ${name}`}
        >
          <Minus size={16} aria-hidden />
        </button>
        <span className="min-w-8 text-center font-mono-code">
          <span className="sr-only">Quantity </span>
          {line.qty}
        </span>
        <button
          type="button"
          className={stepper}
          disabled={disabled || line.qty >= 99}
          onClick={() => onQty(line.qty + 1)}
          aria-label={`One more: ${name}`}
        >
          <Plus size={16} aria-hidden />
        </button>
        {line.unitPrice !== null && (
          <span className="font-mono-code text-xs text-[var(--text-muted)]">{money(line.unitPrice)} each</span>
        )}
        <button
          type="button"
          className={`${secondaryButton} ml-auto`}
          disabled={disabled}
          onClick={() => onQty(0)}
          aria-label={`Remove ${name}`}
        >
          REMOVE
        </button>
      </div>
      {/* Demo offers only carry placeholder addresses, so there is nothing to link to. */}
      {line.url && line.source !== "mock" && (
        <a className="inline-flex min-h-11 items-center gap-1.5 underline" href={line.url} target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden />
          View listing
        </a>
      )}
    </li>
  );
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Appraisal | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<Appraisal>(`/appraisals/${id}`)
      .then(setData)
      .catch((err) => setError(asFailure(err)));
  }, [id]);

  useEffect(load, [load]);

  const back = { href: `/appraisal/${id}/estimate`, label: "ESTIMATE" };
  const order = data?.order;
  const diagnosis = data?.diagnosis?.diagnosis;

  if (!data || !order || !diagnosis) {
    return (
      <PageShell steps={{ appraisalId: id, current: "order" }} eyebrow="PARTS ORDER" title="ORDER PARTS" back={back}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !data ? (
          <Loading label="LOADING PARTS ORDER..." />
        ) : (
          <>
            <p>There is no parts order yet. Look at the likely repairs first.</p>
            <Link href={`/appraisal/${id}/diagnosis`} className={primaryButton}>
              SEE LIKELY REPAIRS
            </Link>
          </>
        )}
      </PageShell>
    );
  }

  const selected = data.selection?.selectedCauses ?? defaultSelectedCauses(diagnosis);
  const overrides = data.selection?.orderOverrides ?? {};
  const removed = removedParts(diagnosis, selected, overrides);
  const vin = data.scan?.vin.value ?? null;
  const vehicle = data.vehicle ? `${data.vehicle.year} ${data.vehicle.make} ${data.vehicle.model}` : null;
  const money = (amount: number) => formatPrice(amount, order.currency);
  const text = orderToText(order, vin, vehicle);

  async function save(orderOverrides: Selection["orderOverrides"]) {
    setSaving(true);
    setError(null);
    setCopied(null);
    try {
      await api(`/appraisals/${id}/selection`, "PUT", { ...data?.selection, selectedCauses: selected, orderOverrides });
      setData(await api<Appraisal>(`/appraisals/${id}`));
    } catch (err) {
      setError(asFailure(err));
    }
    setSaving(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("yes");
    } catch {
      // No clipboard on plain HTTP or when it is blocked: the text is shown for copying by hand.
      setCopied("no");
    }
  }

  return (
    <>
      <div className="print:hidden">
        <PageShell steps={{ appraisalId: id, current: "order" }} eyebrow="PARTS ORDER" title="ORDER PARTS" back={back}>
          <p className="flex gap-2 border border-[var(--warn)] p-3 text-sm">
            <Info size={18} aria-hidden className="shrink-0 text-[var(--warn)]" />
            <span className="min-w-0 break-words">{fitmentBanner(vin)}</span>
          </p>
          {hasDemoData(order) && <p className="text-sm font-semibold text-[var(--warn)]">Parts prices are demo data, not real listings.</p>}
          {error && <ErrorState error={error} onRetry={load} />}
          {saving && <Loading label="UPDATING..." />}

          {order.lineCount === 0 && <p>There are no parts on this order.</p>}
          {order.groups.map((group) => (
            <Panel key={group.supplier} title={group.supplier}>
              <ul className="space-y-3">
                {group.lines.map((line) => (
                  <Line key={line.needKey} line={line} disabled={saving} onQty={(qty) => save(withQty(overrides, line.needKey, qty))} />
                ))}
              </ul>
              <p className="mt-3 flex justify-between border-t border-[var(--border)] pt-3 font-mono-code text-sm font-bold">
                <span>SUPPLIER TOTAL</span>
                <span>{money(group.total)}</span>
              </p>
            </Panel>
          ))}

          {removed.length > 0 && (
            <Panel title="Removed from the order">
              <ul className="space-y-2">
                {removed.map((part) => (
                  <li key={part.needKey} className="flex items-center justify-between gap-3 text-sm">
                    <span>{part.label}</span>
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={saving}
                      onClick={() => save(restored(overrides, part.needKey))}
                      aria-label={`Put back ${part.label}`}
                    >
                      PUT BACK
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {order.lineCount > 0 && (
            <Panel>
              <p className="font-mono-code text-xs tracking-wider text-[var(--text-muted)]">ORDER TOTAL ({order.currency})</p>
              <p className="font-silkscreen mt-2 text-3xl text-[var(--peach)]" aria-live="polite">
                {money(order.total)}
              </p>
              {order.unpricedCount > 0 && (
                <p className="mt-2 text-sm text-[var(--text-muted)]">Parts without a price, not in this total: {order.unpricedCount}</p>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                <a href={`/api/appraisals/${id}/order.csv`} download className={primaryButton}>
                  EXPORT CSV
                </a>
                <button type="button" className={secondaryButton} onClick={() => window.print()}>
                  PRINT PARTS-COUNTER SHEET
                </button>
                <button type="button" className={secondaryButton} onClick={copy}>
                  COPY AS TEXT
                </button>
              </div>
              <p role="status" className="mt-2 text-sm text-[var(--text-muted)]">
                {copied === "yes" && "Copied."}
                {copied === "no" && "Couldn't copy automatically. Select the text below and copy it."}
              </p>
              {copied === "no" && (
                <textarea
                  readOnly
                  value={text}
                  rows={10}
                  aria-label="Parts order as text"
                  className="font-mono-code w-full border border-[var(--border)] bg-[var(--surface-2)] p-2 text-xs"
                  onFocus={(e) => e.currentTarget.select()}
                />
              )}
            </Panel>
          )}
        </PageShell>
      </div>
      <PrintSheet order={order} vin={vin} vehicle={vehicle} />
    </>
  );
}
