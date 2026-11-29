"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const KM_PER_MILE = 1.60934;

type Display = { units: "imperial" | "metric"; currency: string; region: string };

function currencySymbol(currency: string): string {
  const part = new Intl.NumberFormat("en-CA", { style: "currency", currency, currencyDisplay: "narrowSymbol" })
    .formatToParts(0)
    .find((p) => p.type === "currency");
  return part?.value ?? currency;
}

export default function NewAppraisal() {
  const router = useRouter();

  const [odometer, setOdometer] = useState("");
  const [customerFirstName, setCustomerFirstName] = useState("");
  const [baseValue, setBaseValue] = useState("");
  const [region, setRegion] = useState("");

  // Display settings (units, currency, region) come from the server config; metric/CAD until it answers.
  const [display, setDisplay] = useState<Display>({ units: "metric", currency: "CAD", region: "" });
  useEffect(() => {
    fetch("/api/config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Display | null) => d && setDisplay(d))
      .catch(() => {});
  }, []);
  const imperial = display.units === "imperial";

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      const body = {
        userOdometerKm: imperial ? Number(odometer) * KM_PER_MILE : Number(odometer),
        ...(customerFirstName.trim() && {
          customerFirstName: customerFirstName.trim(),
        }),
        ...(baseValue !== "" && {
          baseValueCents: Math.round(Number(baseValue) * 100),
        }),
        ...(region.trim() && {
          region: region.trim(),
        }),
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
                max={imperial ? 1800000 : 3000000}
                step="1"
                required
                value={odometer}
                onChange={(event) => setOdometer(event.target.value)}
                placeholder={imperial ? "e.g. 90000" : "e.g. 145000"}
                className="min-h-14 w-full border border-[var(--border)] bg-[var(--bg)] px-4 pr-16 font-mono-code text-lg text-[var(--text)] outline-none transition-colors focus:border-[var(--peach)]"
              />

              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono-code text-sm text-[var(--text-muted)]">
                {imperial ? "MI" : "KM"}
              </span>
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
                {currencySymbol(display.currency)}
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

            <input
              id="region"
              type="text"
              minLength={2}
              maxLength={10}
              value={region}
              onChange={(event) => setRegion(event.target.value)}
              placeholder={display.region ? `Optional (default ${display.region})` : "Optional"}
              className="min-h-12 w-full border border-[var(--border)] bg-[var(--bg)] px-4 text-[var(--text)] outline-none transition-colors focus:border-[var(--peach)]"
            />
          </div>

          {error && (
            <div className="mb-6 border border-[var(--bad)] bg-[var(--bad)]/10 p-4 text-sm text-[var(--bad)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !odometer}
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