"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { type DistanceUnit, odometerToKm } from "@/components/format";
import { REGION_GROUPS, regionDefault } from "@/components/regions";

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

  return (
    <main className="app-background min-h-screen px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-2xl">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mb-8 font-mono-code text-sm text-[var(--text-muted)] transition-colors hover:text-[var(--peach)]"
        >
          ← BACK TO HOME
        </button>

        <div className="mb-8">
          <p className="font-mono-code text-xs tracking-[0.2em] text-[var(--pink)]">
            NEW VEHICLE APPRAISAL
          </p>

          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-[var(--text)] sm:text-5xl">
            START INSPECTION
          </h1>

          <p className="mt-3 max-w-lg text-[var(--text-muted)]">
            Enter the basic details to create an appraisal. You&apos;ll connect
            the OBD-II device and scan the vehicle in the next step.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-8"
        >
          <div className="mb-6">
            <label
              htmlFor="odometer"
              className="mb-2 block font-mono-code text-xs tracking-widest text-[var(--peach)]"
            >
              ODOMETER READING <span className="text-[var(--bad)]">*</span>
            </label>

            <div className="relative">
              <input
                id="odometer"
                type="number"
                min="1"
                max={unit === "mi" ? "1860000" : "3000000"}
                step="1"
                required
                value={odometer}
                onChange={(event) => setOdometer(event.target.value)}
                placeholder="e.g. 145000"
                className="min-h-14 w-full border border-[var(--border)] bg-[var(--bg)] px-4 pr-28 font-mono-code text-lg text-[var(--text)] outline-none transition-colors focus:border-[var(--peach)]"
              />

              <div role="group" aria-label="Odometer unit" className="absolute right-1 top-1/2 flex -translate-y-1/2">
                {(["km", "mi"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={unit === option}
                    onClick={() => setUnit(option)}
                    className={`min-h-12 min-w-12 font-mono-code text-sm uppercase ${
                      unit === option ? "bg-[var(--peach)] font-bold text-[#12143A]" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-2 text-xs text-[var(--text-faint)]">
              Enter the vehicle&apos;s current odometer reading.
            </p>
          </div>

          <div className="mb-6">
            <label
              htmlFor="customerFirstName"
              className="mb-2 block font-mono-code text-xs tracking-widest text-[var(--text-muted)]"
            >
              CUSTOMER FIRST NAME
            </label>

            <input
              id="customerFirstName"
              type="text"
              maxLength={60}
              value={customerFirstName}
              onChange={(event) => setCustomerFirstName(event.target.value)}
              placeholder="Optional"
              className="min-h-12 w-full border border-[var(--border)] bg-[var(--bg)] px-4 text-[var(--text)] outline-none transition-colors focus:border-[var(--peach)]"
            />
          </div>

          <div className="mb-6">
            <label
              htmlFor="baseValue"
              className="mb-2 block font-mono-code text-xs tracking-widest text-[var(--text-muted)]"
            >
              ESTIMATED VEHICLE VALUE
            </label>

            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
                {currencySymbol(currency)}
              </span>

              <input
                id="baseValue"
                type="number"
                min="0"
                step="0.01"
                value={baseValue}
                onChange={(event) => setBaseValue(event.target.value)}
                placeholder="Optional"
                className="min-h-12 w-full border border-[var(--border)] bg-[var(--bg)] px-4 pl-9 text-[var(--text)] outline-none transition-colors focus:border-[var(--peach)]"
              />
            </div>

            <p className="mt-2 text-xs text-[var(--text-faint)]">
              Used as a starting value for the appraisal.
            </p>
          </div>

          <div className="mb-8">
            <label
              htmlFor="region"
              className="mb-2 block font-mono-code text-xs tracking-widest text-[var(--text-muted)]"
            >
              REGION
            </label>

            <select
              id="region"
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              className="min-h-12 w-full border border-[var(--border)] bg-[var(--bg)] px-4 text-[var(--text)] outline-none transition-colors focus:border-[var(--peach)]"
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

            <p className="mt-2 text-xs text-[var(--text-faint)]">
              Used to find parts that are legal where the car will be sold.
            </p>
          </div>

          <label className="mb-6 flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-6 text-[var(--text)]">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--peach)]"
            />
            <span>
              Customer agrees to a read-only diagnostic scan. Nothing on the car is changed.{" "}
              <span className="text-[var(--bad)]">*</span>
            </span>
          </label>

          {error && (
            <div className="mb-6 border border-[var(--bad)] bg-[var(--bad)]/10 p-4 text-sm text-[var(--bad)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !odometer || !consent}
            className="flex min-h-14 w-full items-center justify-center bg-[var(--peach)] px-6 font-mono-code text-sm font-bold tracking-wider text-[#12143A] transition-colors hover:bg-[#ffe0a4] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "CREATING APPRAISAL..." : "CREATE APPRAISAL →"}
          </button>
        </form>

        <div className="mt-5 flex items-center gap-2 font-mono-code text-xs text-[var(--text-faint)]">
          <span className="h-2 w-2 bg-[var(--ok)]" />
          NEXT STEP: CONNECT OBD-II DEVICE
        </div>
      </div>
    </main>
  );
}