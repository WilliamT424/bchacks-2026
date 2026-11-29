"use client";

import { OctagonAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { type DistanceUnit, odometerToKm } from "@/components/format";
import { REGION_GROUPS, regionDefault } from "@/components/regions";
import { inputClass, labelClass, PageShell, Panel, primaryButton, Spinner } from "@/components/ui";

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
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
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

      const response = await fetch("/api/appraisals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error?.message || "Failed to create appraisal.");
        return;
      }

      router.push(`/appraisal/${data.id}/connect`);
    } catch {
      setError("Couldn't create appraisal. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const optional = <span className="font-normal text-muted"> (optional)</span>;

  return (
    <PageShell
      title="New appraisal"
      subtitle="Enter the basics. You'll connect the adapter and scan the car next."
      back={{ href: "/", label: "Home" }}
    >
      <form onSubmit={handleSubmit} className="space-y-8">
        <Panel flush>
          <div className="divide-y divide-separator">
            <div className="p-4">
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
                  className={`${inputClass} tnum flex-1`}
                />
                <div role="group" aria-label="Odometer unit" className="flex shrink-0 rounded-sm bg-bg p-1">
                  {(["km", "mi"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={unit === option}
                      onClick={() => setUnit(option)}
                      className={`min-h-10 min-w-12 rounded-[6px] text-[15px] font-semibold transition-colors ${
                        unit === option ? "bg-surface-2 text-fg shadow-card" : "text-muted hover:text-fg"
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-[13px] text-muted">Required. The scan compares it with what the car reports.</p>
            </div>

            <div className="p-4">
              <label htmlFor="customerFirstName" className={labelClass}>
                Customer first name{optional}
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
              <p className="mt-2 text-[13px] text-muted">Stays on this device.</p>
            </div>

            <div className="p-4">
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
                  className={`${inputClass} tnum pl-9 pr-16`}
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-muted">{currency}</span>
              </div>
              <p className="mt-2 text-[13px] text-muted">Dealer only. The starting value for the offer.</p>
            </div>

            <div className="p-4">
              <label htmlFor="region" className={labelClass}>
                Region
              </label>
              <select id="region" name="region" value={region} onChange={(event) => setRegion(event.target.value)} className={inputClass}>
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
              <p className="mt-2 text-[13px] text-muted">Used to find parts that are legal where the car will be sold.</p>
            </div>

            <label className="flex min-h-14 cursor-pointer items-start gap-3 p-4 text-[15px] leading-6">
              <input
                type="checkbox"
                name="consent"
                required
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--peach)]"
              />
              <span>Customer agrees to a read-only diagnostic scan. Nothing on the car is changed.</span>
            </label>
          </div>
        </Panel>

        <div className="space-y-3">
          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-sm p-3 text-[15px]" style={{ background: "var(--bad-fill)" }}>
              <OctagonAlert size={20} aria-hidden className="mt-0.5 shrink-0 text-bad" />
              {error}
            </p>
          )}
          <button type="submit" disabled={loading} className={`${primaryButton} w-full`}>
            {loading && <Spinner />}
            {loading ? "Creating appraisal…" : "Continue to connect"}
          </button>
          <p className="text-center text-[13px] text-muted">Next: plug in the adapter or pick a demo car.</p>
        </div>
      </form>
    </PageShell>
  );
}
