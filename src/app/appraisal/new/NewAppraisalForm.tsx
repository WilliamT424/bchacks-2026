"use client";

import { ChevronsUpDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { type DistanceUnit, odometerToKm } from "@/components/format";
import { odometerReadback } from "@/components/odometerReadback";
import { REGION_GROUPS, regionDefault } from "@/components/regions";
import { ErrorState, inputClass, labelClass, PageShell, Panel, primaryButton, Spinner } from "@/components/ui";

function currencySymbol(currency: string): string {
  const part = new Intl.NumberFormat("en-CA", { style: "currency", currency, currencyDisplay: "narrowSymbol" })
    .formatToParts(0)
    .find((p) => p.type === "currency");
  return part?.value ?? currency;
}

type Props = { defaultUnit: DistanceUnit; currency: string; defaultRegion: string };

export function NewAppraisalForm({ defaultUnit, currency, defaultRegion }: Props) {
  const router = useRouter();

  const [odometer, setOdometer] = useState("");
  const [unit, setUnit] = useState<DistanceUnit>(defaultUnit);
  const [consent, setConsent] = useState(false);
  const [customerFirstName, setCustomerFirstName] = useState("");
  const [baseValue, setBaseValue] = useState("");
  const preset = regionDefault(defaultRegion);
  const [region, setRegion] = useState(preset.value);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError(null);
    setLoading(true);

    try {
      const body = {
        userOdometerKm: odometerToKm(Number(odometer), unit),
        ...(customerFirstName.trim() && {
          customerFirstName: customerFirstName.trim(),
        }),
        ...(baseValue !== "" && {
          baseValueCents: Math.round(Number(baseValue) * 100),
        }),
        ...(region && { region }),
      };

      const created = await api<{ id: string }>("/appraisals", "POST", body);
      // Stays busy until the next screen replaces this one, so a second tap can't make a second appraisal.
      router.push(`/appraisal/${created.id}/connect`);
    } catch (err) {
      setError(asFailure(err));
      setLoading(false);
    }
  }

  const readback = odometerReadback(odometer, unit);
  const optional = <span className="font-normal text-muted"> (optional)</span>;
  const hint = "mt-2 px-1 text-[13px] leading-[18px] text-muted";
  // No spin arrows on desktop: the number pad on a phone is the way in.
  const numeric = "tnum [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

  return (
    <PageShell
      title="New appraisal"
      subtitle="Enter the basics. You'll connect the adapter and scan the car next."
      back={{ href: "/", label: "Home" }}
      footer={
        <button type="submit" form="new-appraisal" disabled={loading} className={primaryButton}>
          {loading && <Spinner />}
          {loading ? "Creating appraisal…" : "Continue to connect"}
        </button>
      }
    >
      <form id="new-appraisal" onSubmit={handleSubmit} className="space-y-9">
        <Panel title="Car" note="Required. The scan compares it with what the car reports.">
          <label htmlFor="odometer" className={labelClass}>
            Odometer on the dash
          </label>
          <div className="flex gap-2">
            <input
              id="odometer"
              name="odometer"
              type="number"
              inputMode="numeric"
              min="1"
              max={unit === "mi" ? "1860000" : "3000000"}
              step="1"
              required
              autoComplete="off"
              value={odometer}
              onChange={(event) => setOdometer(event.target.value)}
              placeholder={unit === "mi" ? "e.g. 90000" : "e.g. 145000"}
              className={`${inputClass} ${numeric} min-w-0 flex-1`}
            />
            <div role="group" aria-label="Odometer unit" className="flex shrink-0 gap-0.5 rounded-full bg-fill p-0.5">
              {(["km", "mi"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={unit === option}
                  onClick={() => setUnit(option)}
                  className={`min-h-[46px] min-w-[52px] rounded-full px-3 text-[15px] font-semibold transition-colors duration-150 ${
                    unit === option
                      ? "bg-surface-3 text-fg shadow-[0_3px_8px_rgba(0,0,0,0.25),0_0_0_0.5px_rgba(255,255,255,0.06)]"
                      : "text-muted hover:text-fg"
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
          <p aria-live="polite" className="tnum mt-2 px-1 text-[15px] leading-5 empty:hidden">
            {readback && (
              <>
                {readback.text}
                {readback.high && <span className="block text-warn">That is very high. Check the dash again.</span>}
              </>
            )}
          </p>
        </Panel>

        <Panel title="Customer" note="Stays on this device.">
          <label htmlFor="customerFirstName" className={labelClass}>
            First name{optional}
          </label>
          <input
            id="customerFirstName"
            name="customerFirstName"
            type="text"
            maxLength={60}
            autoComplete="off"
            value={customerFirstName}
            onChange={(event) => setCustomerFirstName(event.target.value)}
            className={inputClass}
          />
        </Panel>

        <Panel title="Pricing" flush>
          <ul className="ios-rows">
            <li className="p-4">
              <label htmlFor="baseValue" className={labelClass}>
                Base trade value{optional}
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[17px] text-muted">
                  {currencySymbol(currency)}
                </span>
                <input
                  id="baseValue"
                  name="baseValue"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  autoComplete="off"
                  value={baseValue}
                  onChange={(event) => setBaseValue(event.target.value)}
                  className={`${inputClass} ${numeric} pl-9 pr-16`}
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-muted">{currency}</span>
              </div>
              <p className={hint}>Dealer only. The starting value for the offer.</p>
            </li>
            <li className="p-4">
              <label htmlFor="region" className={labelClass}>
                Region
              </label>
              <div className="relative">
                <select
                  id="region"
                  name="region"
                  value={region}
                  onChange={(event) => setRegion(event.target.value)}
                  className={`${inputClass} cursor-pointer appearance-none pr-11`}
                >
                  {preset.custom && <option value={preset.value}>{preset.value || "Not set"}</option>}
                  {REGION_GROUPS.map((group) => (
                    <optgroup key={group.country} label={group.country}>
                      {group.regions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronsUpDown size={18} aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-muted" />
              </div>
              <p className={hint}>Used to find parts that are legal where the car will be sold.</p>
            </li>
          </ul>
        </Panel>

        <Panel flush note="Next: plug in the adapter or pick a demo car.">
          <label className="flex min-h-[52px] cursor-pointer items-center gap-3.5 px-4 py-3.5 text-[17px] leading-[22px]">
            <span className="flex-1">Customer agrees to a read-only diagnostic scan. Nothing on the car is changed.</span>
            <input
              type="checkbox"
              role="switch"
              name="consent"
              required
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="ios-switch"
            />
          </label>
        </Panel>

        {error && <ErrorState error={error} />}
      </form>
    </PageShell>
  );
}
