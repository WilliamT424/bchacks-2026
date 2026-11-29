"use client";

import { Car, ChevronsUpDown, CircleCheck, Lock, OctagonAlert, Plus, ScanLine, Search, Settings, ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { appraisalDate } from "@/components/appraisalDate";
import { filterAppraisals, isFiltering, NO_FILTER, statusesIn, type AppraisalFilter } from "@/components/appraisalFilter";
import { useKiosk } from "@/components/kiosk";
import { KioskHome } from "@/components/KioskHome";
import { NavBar, PAGE_TITLE_ID } from "@/components/NavBar";
import {
  ErrorState,
  IconTile,
  inputClass,
  labelClass,
  Loading,
  navButton,
  navIconButton,
  Panel,
  Pill,
  primaryButton,
  Row,
  Rows,
  secondaryButton,
  Spinner,
  TILE,
  type Tone,
} from "@/components/ui";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { odometerText } from "@/lib/rules/format";
import type { Units } from "@/lib/rules/types";

type AppraisalSummary = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  customerFirstName: string | null;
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

// The leading icon says the state in shape as well as colour (severity is never colour alone).
function stateTile(appraisal: AppraisalSummary) {
  if (appraisal.flagCounts.high > 0) return { color: TILE.red, Icon: OctagonAlert };
  if (appraisal.dtcCount > 0) return { color: TILE.orange, Icon: TriangleAlert };
  if (appraisal.status === "scanned") return { color: TILE.green, Icon: CircleCheck };
  return { color: TILE.gray, Icon: Car };
}

const chip =
  "inline-flex min-h-11 items-center gap-2 rounded-full bg-fill px-4 text-[15px] font-medium text-fg transition-colors hover:bg-fill-strong";

export default function Home() {
  const kiosk = useKiosk();
  // Nothing until the device says which it is: history must not flash up on a kiosk.
  if (kiosk === null) return <div className="min-h-screen bg-bg" />;
  return kiosk ? <KioskHome /> : <Dashboard />;
}

function Dashboard() {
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
    <div className="min-h-screen bg-bg">
      <NavBar
        title={APP_NAME}
        action={
          <nav aria-label="Main" className="flex items-center gap-2">
            <Link href="/verify" className={navButton}>
              <ShieldCheck size={18} aria-hidden />
              Check a report
            </Link>
            <Link href="/settings" aria-label="Settings" title="Settings" className={navIconButton}>
              <Settings size={20} aria-hidden />
            </Link>
          </nav>
        }
      />
      <main id="main" className="mx-auto max-w-[720px] px-4 pb-16 pt-2 sm:px-5">
        <header>
          <h1 id={PAGE_TITLE_ID} className="text-large-title text-display">
            {APP_NAME}
          </h1>
          <p className="mt-1 text-[17px] leading-[22px] text-muted">{APP_TAGLINE}</p>
        </header>

        {pinRequired ? (
          <section className="mx-auto mt-10 max-w-md">
            <div className="flex flex-col items-center text-center">
              <IconTile color={TILE.gray}>
                <Lock size={18} aria-hidden />
              </IconTile>
              <h2 className="mt-3 text-title2">Dealer access</h2>
              <p className="mt-1 text-[15px] text-muted">Enter your PIN to open appraisal records.</p>
            </div>
            <form
              className="mt-6 rounded-lg bg-surface p-4"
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
              <p id="pin-error" aria-live="polite" className="mt-2 min-h-5 px-1 text-[15px] text-bad">
                {pinError}
              </p>
              <button type="submit" disabled={unlocking} className={`${primaryButton} mt-2 w-full`}>
                {unlocking && <Spinner />}
                {unlocking ? "Unlocking…" : "Unlock"}
              </button>
            </form>
          </section>
        ) : (
          <div className="mt-7 space-y-9">
            <section aria-labelledby="start-heading" className="overflow-hidden rounded-lg bg-surface">
              <div className="flex items-start gap-4 p-5">
                <span
                  aria-hidden
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] text-white shadow-[inset_0_0.5px_0_rgba(255,255,255,0.3)]"
                  style={{ background: "linear-gradient(160deg, #2997FF 0%, #0060DF 55%, #3634A3 100%)" }}
                >
                  <ScanLine size={28} strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <h2 id="start-heading" className="text-title3">
                    Scan a car
                  </h2>
                  <p className="mt-1 text-[15px] leading-5 text-muted">
                    Read what the car&apos;s computer remembers, price the repairs, and sign a report a buyer can check.
                  </p>
                </div>
              </div>
              <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
                <Link href="/appraisal/new" className={primaryButton}>
                  <Plus size={20} strokeWidth={2.5} aria-hidden />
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
              <Panel title="Recent">
                <div className="flex flex-col items-center py-6 text-center">
                  <IconTile color={TILE.gray}>
                    <Car size={18} aria-hidden />
                  </IconTile>
                  <p className="mt-3 text-[17px] font-semibold">No appraisals yet</p>
                  <p className="mt-1 max-w-xs text-[15px] text-muted">
                    Start one, or try the demo car to see a scan with recently cleared codes.
                  </p>
                </div>
              </Panel>
            ) : (
              <section>
                <div role="search" className="mb-5 space-y-3">
                  <label className="relative block">
                    <span className="sr-only">Search appraisals</span>
                    <Search size={18} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
                    <input
                      type="search"
                      value={filter.query}
                      onChange={(event) => setFilter({ ...filter, query: event.target.value })}
                      placeholder="Search year, make, model or name"
                      className={`${inputClass} min-h-11 pl-10`}
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="relative">
                      <span className="sr-only">Status</span>
                      <select
                        value={filter.status}
                        onChange={(event) => setFilter({ ...filter, status: event.target.value })}
                        className={`${chip} appearance-none pr-10`}
                      >
                        <option value="all">All statuses</option>
                        {statuses.map((status) => (
                          <option key={status} value={status}>
                            {statusOf(status).label}
                          </option>
                        ))}
                      </select>
                      <ChevronsUpDown size={16} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" />
                    </label>
                    <label
                      className={`${chip} cursor-pointer has-[:checked]:bg-accent-soft has-[:checked]:text-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus-ring)]`}
                    >
                      <input
                        type="checkbox"
                        checked={filter.highOnly}
                        onChange={(event) => setFilter({ ...filter, highOnly: event.target.checked })}
                        className="sr-only"
                      />
                      <OctagonAlert size={16} aria-hidden />
                      High flags only
                    </label>
                  </div>
                </div>
                {shown.length === 0 ? (
                  <Panel title="Recent">
                    <p className="font-semibold">No matches</p>
                    <p className="mt-1 text-[15px] text-muted">No appraisals match this search and filter.</p>
                    <button type="button" onClick={() => setFilter(NO_FILTER)} className={`${secondaryButton} mt-4`}>
                      Clear search
                    </button>
                  </Panel>
                ) : (
                  <Panel title="Recent" aside={isFiltering(filter) ? `${shown.length} of ${appraisals.length}` : appraisals.length} flush>
                    <Rows icons>
                      {shown.map((appraisal) => {
                        const status = statusOf(appraisal.status);
                        const high = appraisal.flagCounts.high;
                        const { color, Icon } = stateTile(appraisal);
                        return (
                          <Row
                            key={appraisal.id}
                            href={`/appraisal/${appraisal.id}/findings`}
                            icon={
                              <IconTile color={color}>
                                <Icon size={18} aria-hidden />
                              </IconTile>
                            }
                            label={
                              <span className="font-semibold">
                                {appraisal.vehicle
                                  ? `${appraisal.vehicle.year} ${appraisal.vehicle.make} ${appraisal.vehicle.model}`
                                  : "Vehicle details pending"}
                              </span>
                            }
                            detail={
                              <span className="tnum">
                                {appraisal.customerFirstName && `${appraisal.customerFirstName} · `}
                                {odometerText(appraisal.userOdometerKm, units)} · {appraisalDate(appraisal.createdAt)}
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

            <p className="flex items-start justify-center gap-2 px-4 text-center text-[13px] leading-[18px] text-muted">
              <Lock size={14} aria-hidden className="mt-0.5 shrink-0" />
              {APP_NAME} only reads from the car. It can never clear codes or change settings.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
