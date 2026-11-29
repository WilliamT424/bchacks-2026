"use client";

// PLAN.md §16.6 S7: the parts order, grouped by supplier, with CSV, print and copy. Quantity changes are
// saved on the server, so the estimate and the CSV always match this screen.
import { Copy, Download, ExternalLink, Minus, Plus, Printer, RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { formatPrice } from "@/components/format";
import { ErrorState, ghostBase, ghostButton, inputClass, Loading, Notice, PageShell, Panel, Pill, primaryButton, Spinner, type Tone } from "@/components/ui";
import type { Appraisal } from "@/lib/db/appraisals";
import { defaultSelectedCauses } from "@/lib/estimate/estimate";
import type { OrderLine } from "@/lib/order/order";
import type { Selection } from "@/lib/order/selection";
import { brandText, FITMENT, fitmentBanner, hasDemoData, KIND, orderToText, partName, removedParts, restored, withQty } from "./orderView";
import { PrintSheet } from "./PrintSheet";

// An inset hairline above an element, like the separators between iOS list rows.
const hairline = "relative before:absolute before:left-4 before:right-0 before:top-0 before:h-[0.5px] before:bg-separator";
const actionRow =
  "flex min-h-[52px] w-full items-center gap-3.5 px-4 text-left text-[17px] text-accent transition-colors active:bg-surface-2";
const FITMENT_TONE: Record<keyof typeof FITMENT, Tone> = { confirmed: "ok", likely: "info", check: "warn" };
// An iOS stepper: one grey capsule, 44 px halves, the quantity between them.
const stepperButton =
  "flex h-11 w-11 items-center justify-center rounded-full text-fg transition-colors active:bg-fill-strong disabled:cursor-not-allowed disabled:opacity-40";

function Line({ line, disabled, onQty }: { line: OrderLine; disabled: boolean; onQty: (qty: number) => void }) {
  const name = partName(line);
  const money = (amount: number) => formatPrice(amount, line.currency);
  const fitment = line.fitment ?? "check";
  return (
    <li className="px-4 pb-3 pt-3.5">
      <div className="flex justify-between gap-3">
        <span className="min-w-0 text-headline">{name}</span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="tnum whitespace-nowrap text-headline">{line.extPrice === null ? "No price" : money(line.extPrice)}</span>
          {line.unitPrice !== null && line.qty > 1 && (
            <span className="tnum whitespace-nowrap text-[13px] leading-[18px] text-muted">{money(line.unitPrice)} each</span>
          )}
        </span>
      </div>
      <p className="mt-1 break-words text-[15px] leading-5 text-muted">
        {line.partNumber && (
          <>
            Part #{" "}
            <span translate="no" className="font-mono-code">
              {line.partNumber}
            </span>
            {" · "}
          </>
        )}
        {[brandText(line.brand, line.kind), line.kind && KIND[line.kind], line.findingCode].filter(Boolean).join(" · ")}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Pill tone={FITMENT_TONE[fitment]}>{FITMENT[fitment]}</Pill>
        {line.source === "mock" && <Pill tone="warn">Demo data</Pill>}
      </div>
      {line.notes.length > 0 && (
        <div className="mt-2 space-y-1 text-[13px] leading-[18px] text-muted">
          {line.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center rounded-full bg-fill">
          <button
            type="button"
            className={stepperButton}
            disabled={disabled || line.qty <= 1}
            onClick={() => onQty(line.qty - 1)}
            aria-label={`One fewer: ${name}`}
          >
            <Minus size={18} aria-hidden />
          </button>
          <span className="tnum min-w-7 text-center text-[17px] font-semibold">
            <span className="sr-only">Quantity </span>
            {line.qty}
          </span>
          <button
            type="button"
            className={stepperButton}
            disabled={disabled || line.qty >= 99}
            onClick={() => onQty(line.qty + 1)}
            aria-label={`One more: ${name}`}
          >
            <Plus size={18} aria-hidden />
          </button>
        </div>
        <span className="-mr-3 ml-auto flex items-center">
          {/* Demo offers only carry placeholder addresses, so there is nothing to link to. */}
          {line.url && line.source !== "mock" && (
            <a className={ghostButton} href={line.url} target="_blank" rel="noreferrer" aria-label={`View listing: ${name}`}>
              <ExternalLink size={18} aria-hidden />
              View
            </a>
          )}
          <button
            type="button"
            className={`${ghostBase} w-11 px-0 text-bad`}
            disabled={disabled}
            onClick={() => onQty(0)}
            aria-label={`Remove ${name}`}
            title="Remove"
          >
            <Trash2 size={20} aria-hidden />
          </button>
        </span>
      </div>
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

  const back = { href: `/appraisal/${id}/estimate`, label: "Estimate" };
  const order = data?.order;
  const diagnosis = data?.diagnosis?.diagnosis;

  if (!data || !order || !diagnosis) {
    return (
      <PageShell steps={{ appraisalId: id, current: "order" }} title="Parts order" back={back}>
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !data ? (
          <Loading label="Loading the parts order…" />
        ) : (
          <div className="rounded-lg bg-surface p-4">
            <p className="text-[17px]">There is no parts order yet. Look at the likely repairs first.</p>
            <Link href={`/appraisal/${id}/diagnosis`} className={`${primaryButton} mt-4 w-full`}>
              See likely repairs
            </Link>
          </div>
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
        <PageShell steps={{ appraisalId: id, current: "order" }}
          title="Parts order"
          subtitle={
            <span className="tnum">
              {order.lineCount} part{order.lineCount === 1 ? "" : "s"} · {order.groups.length} supplier{order.groups.length === 1 ? "" : "s"}
              {vehicle && ` · ${vehicle}`}
            </span>
          }
          back={back}
          action={
            saving ? (
              <span role="status" className="glass inline-flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-medium text-muted">
                <Spinner size={16} />
                Saving…
              </span>
            ) : undefined
          }
          footer={
            order.lineCount > 0 && (
              <a href={`/api/appraisals/${id}/order.csv`} download className={primaryButton}>
                <Download size={20} aria-hidden />
                Export CSV
              </a>
            )
          }
        >
          <div className="space-y-2">
            <Notice tone="warn">
              <span className="break-words">{fitmentBanner(vin)}</span>
            </Notice>
            {hasDemoData(order) && <Notice tone="warn">Parts prices are demo data, not real listings.</Notice>}
          </div>
          {error && <ErrorState error={error} onRetry={load} />}

          {order.lineCount === 0 && <div className="rounded-lg bg-surface p-4 text-[17px] text-muted">There are no parts on this order.</div>}
          {order.groups.map((group) => (
            <Panel key={group.supplier} title={group.supplier} aside={money(group.total)} flush>
              <ul className="ios-rows">
                {group.lines.map((line) => (
                  <Line key={line.needKey} line={line} disabled={saving} onQty={(qty) => save(withQty(overrides, line.needKey, qty))} />
                ))}
              </ul>
            </Panel>
          ))}

          {removed.length > 0 && (
            <Panel title="Removed from the order" flush>
              <ul className="ios-rows">
                {removed.map((part) => (
                  <li key={part.needKey} className="flex min-h-[52px] items-center justify-between gap-3 py-1.5 pl-4 pr-1 text-[17px]">
                    <span className="min-w-0 text-muted line-through decoration-faint">{part.label}</span>
                    <button
                      type="button"
                      className={ghostButton}
                      disabled={saving}
                      onClick={() => save(restored(overrides, part.needKey))}
                      aria-label={`Put back ${part.label}`}
                    >
                      <RotateCcw size={16} aria-hidden />
                      Put back
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {order.lineCount > 0 && (
            <section aria-label="Order total" className="overflow-hidden rounded-lg bg-surface">
              <div className="px-4 pb-4 pt-3.5">
                <p className="text-[15px] font-medium text-muted">Order total ({order.currency})</p>
                <p className="font-rounded tnum mt-1 text-[40px] font-bold leading-[46px] tracking-[-0.02em]" aria-live="polite">
                  {money(order.total)}
                </p>
                {order.unpricedCount > 0 && (
                  <p className="mt-1.5 text-[15px] text-muted">
                    {order.unpricedCount} part{order.unpricedCount === 1 ? "" : "s"} without a price, not in this total.
                  </p>
                )}
              </div>
              {/* Card actions as an iOS action list: blue label rows, so they fit a 360 px phone. */}
              <ul className={`ios-rows ${hairline} [--row-inset:50px]`}>
                <li>
                  <button type="button" className={actionRow} onClick={() => window.print()}>
                    <Printer size={20} aria-hidden />
                    Print sheet
                  </button>
                </li>
                <li>
                  <button type="button" className={actionRow} onClick={copy}>
                    <Copy size={20} aria-hidden />
                    {copied === "yes" ? "Copied" : "Copy as text"}
                  </button>
                </li>
              </ul>
              <p role="status" className="px-4 pb-3 text-[13px] text-muted empty:hidden">
                {copied === "yes" && "Copied."}
                {copied === "no" && "Couldn't copy automatically. Select the text below and copy it."}
              </p>
              {copied === "no" && (
                <div className="px-4 pb-4">
                  <textarea
                    readOnly
                    value={text}
                    rows={10}
                    aria-label="Parts order as text"
                    className={`${inputClass} block py-3 font-mono-code !text-[13px] !leading-[18px]`}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </div>
              )}
            </section>
          )}
        </PageShell>
      </div>
      <PrintSheet order={order} vin={vin} vehicle={vehicle} />
    </>
  );
}
