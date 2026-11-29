"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, asFailure } from "@/components/api";
import { filterAppraisals, isFiltering, NO_FILTER, statusesIn, type AppraisalFilter } from "@/components/appraisalFilter";
import { secondaryButton } from "@/components/ui";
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

function PixelCar() {
  return (
    <Image
      src="/images/hero-car-transparent.png"
      alt="Yellow retro pixel-art sports car with pink graphics"
      width={1573}
      height={565}
      priority
      className="w-full max-w-[520px] h-auto object-contain"
    />
  );
}

function PixelLogo() {
  return (
    <div className="relative inline-block">
      <div
        className="absolute translate-x-[4px] translate-y-[4px] font-silkscreen text-[var(--pink)]"
        aria-hidden="true"
      >
        TRADE-IN
        <br />
        TRUTH
      </div>

      <div className="relative font-silkscreen leading-[1.65] text-[var(--peach)]">
        TRADE-IN
        <br />
        TRUTH
      </div>
    </div>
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
    setUnlocking(true);
    setPinError("");

    try {
      const response = await fetch("/api/pin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ pin }),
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

  function formatDate(date: string) {
    return new Date(date).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }


  function getStatusLabel(status: string) {
    switch (status) {
      case "draft":
        return "DRAFT";
      case "scanned":
        return "SCANNED";
      case "scanning":
        return "SCANNING";
      case "scan_failed":
        return "SCAN FAILED";
      default:
        return status.replace(/_/g, " ").toUpperCase();
    }
  }

  return (
    <main className="app-background min-h-screen">
      <div className="mx-auto max-w-[1100px] px-5 sm:px-8">
        {/* Header */}
        <header className="flex items-start justify-between border-b border-[var(--border)] py-7">
          <div>
            <PixelLogo />

            <p className="mt-3 font-mono-code text-[10px] tracking-[0.2em] text-[var(--text-muted)]">
              OLD PHONE. HONEST CARS.
            </p>
          </div>

          <nav className="flex gap-4 font-mono-code text-xs">
            <Link href="/verify" className="flex min-h-11 items-center text-[var(--text-muted)] hover:text-[var(--peach)]">
              CHECK A REPORT
            </Link>
            <Link href="/settings" className="flex min-h-11 items-center text-[var(--text-muted)] hover:text-[var(--peach)]">
              DEVICE
            </Link>
          </nav>
        </header>

        {/* Main content */}
        {pinRequired ? (
          <section className="mx-auto mt-16 max-w-md border border-[var(--border)] bg-[var(--surface)] p-6">
            <p className="font-mono-code text-xs tracking-widest text-[var(--peach)]">
              AUTHENTICATION REQUIRED
            </p>

            <h1 className="mt-4 text-2xl font-semibold tracking-tight">
              Dealer access
            </h1>

            <p className="mt-2 text-sm text-[var(--text-muted)]">
              Enter your PIN to access appraisal records.
            </p>

            <form
              className="mt-6 flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                unlock();
              }}
            >
              <input
                type="password"
                value={pin}
                onChange={(event) => setPin(event.target.value)}
                placeholder="ENTER PIN"
                autoComplete="current-password"
                className="min-h-12 border border-[var(--border)] bg-[var(--bg)] px-4 font-mono-code text-[var(--text)] outline-none focus:border-[var(--peach)]"
              />

              {pinError && (
                <p className="text-sm text-[var(--bad)]">{pinError}</p>
              )}

              <button
                type="submit"
                disabled={!pin || unlocking}
                className="min-h-12 bg-[var(--peach)] px-5 font-semibold text-[#12143A] transition-colors hover:bg-[#ffe0a4] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {unlocking ? "AUTHENTICATING..." : "UNLOCK SYSTEM →"}
              </button>
            </form>
          </section>
        ) : (
          <>
            {/* Hero */}
            <section className="grid gap-10 border-b border-[var(--border)] py-12 sm:grid-cols-[1.3fr_0.7fr] sm:py-16">
              <div className="flex flex-col items-start">
                <p className="font-mono-code text-xs tracking-[0.2em] text-[var(--peach)]">
                  TRADE-IN ASSESSMENT / MADE TRANSPARENT
                </p>

                <h1 className="font-display mt-5 max-w-xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
                  KNOW WHAT&apos;S
                  <br />
                  <span className="text-[var(--peach)]">UNDER THE HOOD.</span>
                </h1>

                <p className="mt-5 max-w-md text-base leading-7 text-[var(--text-muted)]">
                  A second life for old phones. A clearer picture of the cars
                  they inspect. Scan, inspect, and make decisions with evidence.
                </p>

                <Link
                  href="/appraisal/new"
                  className="group mt-8 inline-flex min-h-14 items-center gap-4 border-2 border-[var(--peach)] bg-[var(--peach)] px-6 font-semibold text-[#12143A] transition-all hover:bg-transparent hover:text-[var(--peach)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--peach)]"
                >
                  <span className="font-silkscreen text-xl">+</span>
                  <span>START NEW APPRAISAL</span>
                  <span className="transition-transform group-hover:translate-x-1">
                    →
                  </span>
                </Link>

                <button type="button" onClick={startDemo} disabled={startingDemo} className={`${secondaryButton} mt-3`}>
                  {startingDemo ? "STARTING DEMO..." : "TRY DEMO CAR"}
                </button>
                {demoError && (
                  <p role="alert" className="mt-2 text-sm text-[var(--bad)]">
                    {demoError}
                  </p>
                )}

                <p className="mt-3 font-mono-code text-[10px] tracking-wider text-[var(--text-faint)]">
                  CONNECT / SCAN / VERIFY
                </p>
              </div>

              {/* Pixel illustration */}
              <div className="relative flex min-h-[190px] items-center justify-center border border-[var(--border)] bg-[var(--surface)] sm:min-h-[260px]">
                <div className="absolute left-3 top-3 font-mono-code text-[10px] tracking-widest text-[var(--text-faint)]">
                  FIG. 001
                </div>

                <div className="absolute bottom-3 right-3 font-mono-code text-[10px] text-[var(--text-faint)]">
                  OBD-II / READY
                </div>

                <div className="absolute inset-0 opacity-20">
                  <div
                    className="h-full w-full"
                    style={{
                      backgroundImage:
                        "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
                      backgroundSize: "24px 24px",
                    }}
                  />
                </div>

                <div className="relative z-10 flex w-full items-center justify-center px-4">
                  <div className="w-full drop-shadow-[0_0_24px_rgba(247,208,138,0.16)]">
                    <PixelCar />
                  </div>
                </div>

                <div className="absolute bottom-10 left-3 h-2 w-2 bg-[var(--peach)]" />
                <div className="absolute right-4 top-10 h-2 w-2 bg-[var(--pink)]" />
              </div>
            </section>

            {/* Garage */}
            <section className="py-10">
              <div className="flex items-end justify-between border-b border-[var(--border)] pb-4">
                <div>
                  <p className="font-mono-code text-[10px] tracking-[0.2em] text-[var(--text-muted)]">
                    YOUR RECORDS / 01
                  </p>

                  <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight">
                    Recent appraisals
                  </h2>
                </div>

                <p className="font-mono-code text-xs text-[var(--peach)]">
                  {isFiltering(filter) && `${shown.length.toString().padStart(2, "0")} OF `}
                  {appraisals.length.toString().padStart(2, "0")} RECORDS
                </p>
              </div>

              {!loading && !error && appraisals.length > 0 && (
                <div role="search" className="flex flex-wrap items-end gap-3 border-b border-[var(--border)] py-4">
                  <label className="flex min-w-[200px] flex-1 flex-col gap-1">
                    <span className="font-mono-code text-[10px] tracking-wider text-[var(--text-muted)]">SEARCH</span>
                    <input
                      type="search"
                      value={filter.query}
                      onChange={(event) => setFilter({ ...filter, query: event.target.value })}
                      placeholder="Year, make or model"
                      className="min-h-11 border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] outline-none focus:border-[var(--peach)]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-mono-code text-[10px] tracking-wider text-[var(--text-muted)]">STATUS</span>
                    <select
                      value={filter.status}
                      onChange={(event) => setFilter({ ...filter, status: event.target.value })}
                      className="min-h-11 border border-[var(--border)] bg-[var(--bg)] px-3 font-mono-code text-xs text-[var(--text)] outline-none focus:border-[var(--peach)]"
                    >
                      <option value="all">ALL</option>
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {getStatusLabel(status)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex min-h-11 items-center gap-2 font-mono-code text-xs">
                    <input
                      type="checkbox"
                      checked={filter.highOnly}
                      onChange={(event) => setFilter({ ...filter, highOnly: event.target.checked })}
                      className="h-5 w-5 accent-[var(--peach)]"
                    />
                    HIGH-SEVERITY FLAGS ONLY
                  </label>
                </div>
              )}

              {loading ? (
                <div className="py-10 font-mono-code text-xs text-[var(--text-muted)]">
                  LOADING RECORDS...
                </div>
              ) : error ? (
                <div className="border-l-2 border-[var(--bad)] py-6 pl-4">
                  <p className="text-sm text-[var(--text-muted)]">{error}</p>

                  <button
                    onClick={loadAppraisals}
                    className="mt-4 min-h-11 border border-[var(--border)] px-4 font-mono-code text-xs hover:border-[var(--peach)] hover:text-[var(--peach)]"
                  >
                    RETRY →
                  </button>
                </div>
              ) : appraisals.length === 0 ? (
                <div className="grid gap-8 py-10 sm:grid-cols-[180px_1fr] sm:items-center">
                  <div className="flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] p-6">
                    <PixelCar />
                  </div>

                  <div>
                    <p className="font-mono-code text-xs tracking-widest text-[var(--peach)]">
                      NO RECORDS FOUND / 000
                    </p>

                    <h3 className="mt-3 text-xl font-semibold">
                      Your garage is empty.
                    </h3>

                    <p className="mt-2 max-w-md text-sm leading-6 text-[var(--text-muted)]">
                      Your first inspection starts here. Create an appraisal to
                      begin gathering vehicle evidence.
                    </p>

                    <Link
                      href="/appraisal/new"
                      className="mt-5 inline-flex min-h-11 items-center gap-3 border border-[var(--border)] px-4 font-mono-code text-xs text-[var(--peach)] transition-colors hover:border-[var(--peach)] hover:bg-[var(--surface)]"
                    >
                      BEGIN FIRST INSPECTION →
                    </Link>
                  </div>
                </div>
              ) : shown.length === 0 ? (
                <div className="py-10">
                  <p className="font-mono-code text-xs tracking-widest text-[var(--peach)]">NO MATCHES / 000</p>
                  <p className="mt-2 text-sm text-[var(--text-muted)]">No appraisals match this search and filter.</p>
                  <button
                    type="button"
                    onClick={() => setFilter(NO_FILTER)}
                    className="mt-4 min-h-11 border border-[var(--border)] px-4 font-mono-code text-xs hover:border-[var(--peach)] hover:text-[var(--peach)]"
                  >
                    CLEAR SEARCH →
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {shown.map((appraisal, index) => (
                    <Link
                      key={appraisal.id}
                      href={`/appraisal/${appraisal.id}/findings`}
                      className="group grid gap-4 py-5 transition-colors hover:bg-[var(--surface)] sm:grid-cols-[50px_1fr_auto] sm:items-center sm:px-3"
                    >
                      <span className="font-silkscreen text-xs text-[var(--text-faint)]">
                        {(index + 1).toString().padStart(2, "0")}
                      </span>

                      <div>
                        <h3 className="font-semibold group-hover:text-[var(--peach)]">
                          {appraisal.vehicle
                            ? `${appraisal.vehicle.year} ${appraisal.vehicle.make} ${appraisal.vehicle.model}`
                            : "Vehicle details pending"}
                        </h3>

                        <p className="mt-1 font-mono-code text-xs text-[var(--text-muted)]">
                          {odometerText(appraisal.userOdometerKm, units)} / {formatDate(appraisal.createdAt)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                        <span className="font-mono-code text-[10px] tracking-wider text-[var(--text-muted)]">
                          {getStatusLabel(appraisal.status)}
                        </span>

                        {appraisal.dtcCount > 0 && (
                          <span className="font-mono-code text-xs text-[var(--bad)]">
                            {appraisal.dtcCount} DTC
                          </span>
                        )}

                        {appraisal.flagCounts.high > 0 && (
                          <span className="font-mono-code text-xs text-[var(--bad)]">
                            {appraisal.flagCounts.high} HIGH
                          </span>
                        )}

                        <span className="text-[var(--peach)] transition-transform group-hover:translate-x-1">
                          →
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* Footer */}
        <footer className="flex flex-col gap-2 border-t border-[var(--border)] py-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono-code text-[10px] tracking-wider text-[var(--text-faint)]">
            TRADE-IN TRUTH / BUILT FOR BETTER DECISIONS
          </p>

          <p className="font-mono-code text-[10px] text-[var(--text-faint)]">
            SYSTEM 001
          </p>
        </footer>
      </div>
    </main>
  );
}