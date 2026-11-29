"use client";

import { Car, Plus, Search, Settings } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { filterAppraisals, isFiltering, NO_FILTER, statusesIn, type AppraisalFilter } from "@/components/appraisalFilter";
import {
  ErrorState,
  ghostButton,
  inputClass,
  labelClass,
  Loading,
  Panel,
  Pill,
  primaryButton,
  Row,
  Rows,
  secondaryButton,
  Spinner,
  type Tone,
} from "@/components/ui";
import { odometerText } from "@/lib/rules/format";
import type { Units } from "@/lib/rules/types";

type AppraisalSummary = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  userOdometerKm: number;
  scenarioId: string | null;
  vehicle: {
    year: number;
    make: string;
    model: string;
    trim: string | null;
  } | null;
  flagCounts: {
    high: number;
    medium: number;
    info: number;
  };
  dtcCount: number;
};

const STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  scanning: { label: "Scanning", tone: "info" },
  scanned: { label: "Scanned", tone: "ok" },
  scan_failed: { label: "Scan failed", tone: "bad" },
};

function statusOf(status: string) {
  const label = status.replace(/_/g, " ");
  return STATUS[status] ?? { label: label.charAt(0).toUpperCase() + label.slice(1), tone: "neutral" as const };
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function PixelCar({ priority = false, className = "" }: { priority?: boolean; className?: string }) {
  return (
    <Image
      src="/images/hero-car-transparent.png"
      alt="Yellow retro pixel-art sports car with pink graphics"
      width={1573}
      height={565}
      priority={priority}
      className={`h-auto w-full object-contain ${className}`}
    />
  );
}

function PixelLogo() {
  return (
    <p className="font-silkscreen text-xl leading-[1.4] text-peach [text-shadow:3px_3px_0_var(--pink)]">
      TRADE-IN
      <br />
      TRUTH
    </p>
  );
}

export default function Home() {
  const router = useRouter();
  const [startingDemo, setStartingDemo] = useState(false);
  const [demoError, setDemoError] = useState("");
  const [appraisals, setAppraisals] = useState<AppraisalSummary[]>([]);
  const [units, setUnits] = useState<Units>("metric");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pinRequired, setPinRequired] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [filter, setFilter] = useState<AppraisalFilter>(NO_FILTER);
  const shown = filterAppraisals(appraisals, filter);
  const statuses = statusesIn(appraisals);

  async function loadAppraisals() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/appraisals");

      if (response.status === 401) {
        setPinRequired(true);
        setLoading(false);
        return;
      }

      if (!response.ok) {
        throw new Error("Couldn't load appraisals.");
      }

      const data = await response.json();
      // The odometer is stored in km; show it the way the other screens do.
      const settings = await api<{ units: Units }>("/config").catch(() => null);
      if (settings) setUnits(settings.units);
      setAppraisals(data.appraisals);
    } catch {
      setError("Couldn't load your appraisals. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAppraisals();
  }, []);

  async function unlock() {
    if (!pin.trim()) {
      setPinError("Enter your PIN.");
      return;
    }
    setUnlocking(true);
    setPinError("");

    try {
      const response = await fetch("/api/pin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pin: pin.trim() }),
      });

      if (!response.ok) {
        setPinError("Invalid PIN. Try again.");
        return;
      }

      setPinRequired(false);
      setPin("");
      await loadAppraisals();
    } catch {
      setPinError("Couldn't unlock the app. Try again.");
    } finally {
      setUnlocking(false);
    }
  }

  async function startDemo() {
    setStartingDemo(true);
    setDemoError("");

    try {
      const demo = await api<{ id: string }>("/demo/appraisals", "POST", { scenarioId: "cleared-jetta" });
      router.push(`/appraisal/${demo.id}/findings`);
    } catch (err) {
      setDemoError(asFailure(err).message);
      setStartingDemo(false);
    }
  }

  return (
    <div className="app-background min-h-screen">
      <main id="main" className="mx-auto max-w-[720px] px-4 pb-12 pt-[max(24px,env(safe-area-inset-top))] sm:px-6">
        <header className="flex items-start justify-between gap-4">
          <div>
            <PixelLogo />
            <p className="mt-2 text-[15px] text-muted">Old phone. Honest cars.</p>
          </div>
          <nav className="-mr-2 flex items-center" aria-label="Main">
            <Link href="/verify" className={ghostButton}>
              Check a report
            </Link>
            <Link href="/settings" aria-label="Settings" className={`${ghostButton} w-11`}>
              <Settings size={22} aria-hidden />
            </Link>
          </nav>
        </header>

        {pinRequired ? (
          <section className="mx-auto mt-12 max-w-md">
            <h1 className="text-[28px] font-bold tracking-tight">Dealer access</h1>
            <p className="mt-1 text-[15px] text-muted">Enter your PIN to open appraisal records.</p>
            <form
              className="mt-6 rounded-md border border-separator bg-surface p-4 shadow-card"
              onSubmit={(event) => {
                event.preventDefault();
                unlock();
              }}
            >
              <label htmlFor="pin" className={labelClass}>
                PIN
              </label>
              <input
                id="pin"
                name="pin"
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                autoComplete="current-password"
                aria-invalid={pinError ? true : undefined}
                aria-describedby="pin-error"
                className={`${inputClass} tnum tracking-[0.3em]`}
              />
              <p id="pin-error" aria-live="polite" className="mt-2 min-h-5 text-[15px] text-bad">
                {pinError}
              </p>
              <button type="submit" disabled={unlocking} className={`${primaryButton} mt-2 w-full`}>
                {unlocking && <Spinner />}
                {unlocking ? "Unlocking…" : "Unlock"}
              </button>
            </form>
          </section>
        ) : (
          <div className="mt-8 space-y-10">
            <section className="overflow-hidden rounded-lg border border-separator bg-surface shadow-card">
              <div className="grid items-center gap-4 p-5 sm:grid-cols-[1fr_auto] sm:p-6">
                <div>
                  <h1 className="text-[28px] font-bold leading-tight tracking-tight sm:text-[32px]">
                    Know what&apos;s <span className="text-peach">under the hood.</span>
                  </h1>
                  <p className="mt-2 max-w-sm text-[15px] leading-6 text-muted">
                    Scan the car&apos;s computer, see what it remembers, and price the trade-in with evidence.
                  </p>
                </div>
                <PixelCar priority className="mx-auto max-w-[300px] sm:w-[240px]" />
              </div>
              <div className="grid gap-3 border-t border-separator p-4 sm:grid-cols-2 sm:px-6">
                <Link href="/appraisal/new" className={primaryButton}>
                  <Plus size={20} aria-hidden />
                  New appraisal
                </Link>
                <button type="button" onClick={startDemo} disabled={startingDemo} className={secondaryButton}>
                  {startingDemo ? <Spinner /> : <Car size={20} aria-hidden />}
                  {startingDemo ? "Starting demo…" : "Try the demo car"}
                </button>
                {demoError && (
                  <p role="alert" className="text-[15px] text-bad sm:col-span-2">
                    {demoError}
                  </p>
                )}
              </div>
            </section>

            {loading ? (
              <Loading label="Loading appraisals…" />
            ) : error ? (
              <ErrorState error={new ApiFailure(error, "load_failed", null)} onRetry={loadAppraisals} />
            ) : appraisals.length === 0 ? (
              <Panel title="Recent appraisals">
                <div className="flex flex-col items-center py-4 text-center">
                  <PixelCar className="max-w-[180px] opacity-80" />
                  <p className="mt-4 font-semibold">No appraisals yet.</p>
                  <p className="mt-1 max-w-xs text-[15px] text-muted">
                    Start one and pick a demo car on the connect step to see how it works.
                  </p>
                </div>
              </Panel>
            ) : (
              <section>
                <div role="search" className="mb-3 space-y-3">
                  <label className="relative block">
                    <span className="sr-only">Search appraisals</span>
                    <Search size={18} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
                    <input
                      type="search"
                      value={filter.query}
                      onChange={(event) => setFilter({ ...filter, query: event.target.value })}
                      placeholder="Search year, make or model…"
                      className={`${inputClass} rounded-[12px] border-separator bg-surface pl-10`}
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="relative">
                      <span className="sr-only">Status</span>
                      <select
                        value={filter.status}
                        onChange={(event) => setFilter({ ...filter, status: event.target.value })}
                        className="min-h-11 rounded-full border border-separator bg-surface px-4 text-[15px] text-fg"
                      >
                        <option value="all">All statuses</option>
                        {statuses.map((status) => (
                          <option key={status} value={status}>
                            {statusOf(status).label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-separator bg-surface px-4 text-[15px]">
                      <input
                        type="checkbox"
                        checked={filter.highOnly}
                        onChange={(event) => setFilter({ ...filter, highOnly: event.target.checked })}
                        className="h-4 w-4 accent-[var(--peach)]"
                      />
                      High flags only
                    </label>
                  </div>
                </div>
                {shown.length === 0 ? (
                  <Panel title="Recent appraisals">
                    <p className="font-semibold">No matches.</p>
                    <p className="mt-1 text-[15px] text-muted">No appraisals match this search and filter.</p>
                    <button type="button" onClick={() => setFilter(NO_FILTER)} className={`${secondaryButton} mt-4`}>
                      Clear search
                    </button>
                  </Panel>
                ) : (
              <Panel title="Recent appraisals" aside={isFiltering(filter) ? `${shown.length} of ${appraisals.length}` : appraisals.length} flush>
                <Rows>
                  {shown.map((appraisal) => {
                    const status = statusOf(appraisal.status);
                    const high = appraisal.flagCounts.high;
                    return (
                      <Row
                        key={appraisal.id}
                        href={`/appraisal/${appraisal.id}/findings`}
                        label={
                          <span className="font-semibold">
                            {appraisal.vehicle
                              ? `${appraisal.vehicle.year} ${appraisal.vehicle.make} ${appraisal.vehicle.model}`
                              : "Vehicle details pending"}
                          </span>
                        }
                        detail={
                          <span className="tnum">
                            {odometerText(appraisal.userOdometerKm, units)} · {formatDate(appraisal.createdAt)}
                          </span>
                        }
                        value={
                          <span className="flex flex-col items-end gap-1">
                            <Pill tone={status.tone}>{status.label}</Pill>
                            {high > 0 ? (
                              <Pill tone="bad">{high} high</Pill>
                            ) : (
                              appraisal.dtcCount > 0 && (
                                <Pill tone="warn">
                                  {appraisal.dtcCount} code{appraisal.dtcCount === 1 ? "" : "s"}
                                </Pill>
                              )
                            )}
                          </span>
                        }
                      />
                    );
                  })}
                </Rows>
              </Panel>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
