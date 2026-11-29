"use client";

import { useRouter, useParams } from "next/navigation";
import { useState } from "react";

const scanSteps = [
  "Initializing OBD-II interface...",
  "Connecting to vehicle ECU...",
  "Reading VIN and vehicle information...",
  "Checking diagnostic trouble codes...",
  "Reading readiness monitors...",
  "Collecting live engine data...",
];

export default function ConnectPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const appraisalId = params.id;

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");

  async function startDemoScan() {
    setScanning(true);
    setError("");
    setProgress(0);

    const startedAt = new Date();

    try {
      const appraisalResponse = await fetch(`/api/appraisals/${appraisalId}`);

      if (!appraisalResponse.ok) {
        const data = await appraisalResponse.json();
        throw new Error(data.error?.message || "Failed to load appraisal.");
      }

      const appraisal = await appraisalResponse.json();

      const userOdometerKm = appraisal.userOdometerKm;

      for (let i = 0; i < scanSteps.length; i++) {
        setStep(scanSteps[i]);
        setProgress(Math.round(((i + 1) / scanSteps.length) * 100));

        await new Promise((resolve) => setTimeout(resolve, 700));
      }

      const finishedAt = new Date();

      const scan = {
        schemaVersion: 1,
        startedAt: startedAt.toISOString(),
        finishedAt: finishedAt.toISOString(),
        durationMs: finishedAt.getTime() - startedAt.getTime(),
        transport: "mock" as const,
        scenarioId: "cleared-jetta",

        adapter: {
          version: "Demo Adapter 1.0",
          protocol: "ISO 15765-4 CAN",
          protocolLabel: "CAN (11-bit, 500 kbaud)",
          voltage: 14.2,
        },

        vin: {
          value: "3VWD17AJ9EM359623",
          source: "obd" as const,
          checkDigitValid: true,
        },

        ecus: ["Engine Control Module"],
        supportedPids: {
          "Engine Control Module": [
            "01 01",
            "01 03",
            "01 04",
            "01 05",
            "01 0C",
            "01 0D",
            "01 0F",
            "01 11",
            "01 1F",
            "01 2F",
            "01 42",
          ],
        },

        mil: {
          on: true,
          dtcCount: 1,
        },

        monitors: {
          misfire: { state: "complete" as const, continuous: true },
          fuelSystem: { state: "complete" as const, continuous: true },
          components: { state: "complete" as const, continuous: true },
          catalyst: { state: "incomplete" as const, continuous: false },
          heatedCatalyst: { state: "unsupported" as const, continuous: false },
          evap: { state: "incomplete" as const, continuous: false },
          secondaryAir: { state: "unsupported" as const, continuous: false },
          acRefrigerant: { state: "unsupported" as const, continuous: false },
          o2Sensor: { state: "complete" as const, continuous: false },
          o2Heater: { state: "complete" as const, continuous: false },
          egrVvt: { state: "complete" as const, continuous: false },
        },

        ignition: "spark" as const,

        dtcs: [
          {
            code: "P0420",
            kind: "permanent" as const,
            ecu: "Engine Control Module",
            system: "powertrain" as const,
            generic: true,
          },
        ],

        sinceCleared: {
          distanceKm: 14.5,
          warmups: 2,
          minutes: 34,
          saturated: {
            distance: false,
            warmups: false,
          },
        },

        withMil: {
          distanceKm: null,
          minutes: null,
        },

        freezeFrame: {
          dtc: "P0420",
          rpm: 2180,
          coolantC: 91,
          speedKph: 72,
          loadPct: 36,
        },

        live: {
          loadPct: 22,
          coolantC: 89,
          rpm: 812,
          speedKph: 0,
          runtimeS: 1240,
          fuelPct: 46,
          moduleV: 14.2,
        },

        odometer: {
          pidKm: null,
          userKm: userOdometerKm,
        },

        engineRunning: true,
        errors: [],
        complete: true,

        rawLog: [
          "DEMO MODE — simulated OBD-II data",
          "VIN read successfully",
          "DTC P0420 detected — permanent",
          "Catalyst monitor incomplete",
          "Vehicle memory cleared approximately 14.5 km ago",
        ],
      };

      setStep("Submitting scan results...");

      const scanResponse = await fetch(`/api/appraisals/${appraisalId}/scan`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(scan),
      });

      const scanData = await scanResponse.json();

      if (!scanResponse.ok) {
        throw new Error(
          scanData.error?.message || "Failed to submit scan results.",
        );
      }

      setProgress(100);
      setStep("Scan complete!");

      await new Promise((resolve) => setTimeout(resolve, 500));

      router.push(`/appraisal/${appraisalId}/findings`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong during the demo scan.",
      );
      setScanning(false);
    }
  }

  return (
    <main className="app-background min-h-screen px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => router.push(`/appraisal/${appraisalId}`)}
          className="mb-8 font-mono-code text-sm text-[var(--text-muted)] transition-colors hover:text-[var(--peach)]"
        >
          ← BACK
        </button>

        <div className="mb-8">
          <p className="font-mono-code text-xs tracking-[0.2em] text-[var(--pink)]">
            VEHICLE CONNECTION
          </p>

          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-[var(--text)] sm:text-5xl">
            CONNECT VEHICLE
          </h1>

          <p className="mt-3 max-w-xl text-[var(--text-muted)]">
            Connect an OBD-II adapter to retrieve vehicle diagnostics, or run a
            simulated scan to explore the appraisal workflow.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          {/* Real Bluetooth connection */}
          <div className="border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center border border-[var(--border)] bg-[var(--bg)]">
                <span className="font-mono-code text-xl text-[var(--text-muted)]">
                  BT
                </span>
              </div>

              <span className="border border-[var(--border)] px-2 py-1 font-mono-code text-[10px] text-[var(--text-muted)]">
                HARDWARE
              </span>
            </div>

            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              Bluetooth OBD-II
            </h2>

            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
              Connect a compatible Bluetooth OBD-II adapter and read diagnostic
              data directly from the vehicle.
            </p>

            <div className="mt-5 border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 bg-[var(--text-faint)]" />
                <span className="font-mono-code text-xs text-[var(--text-muted)]">
                  BLUETOOTH SCANNING NOT YET AVAILABLE
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled
              className="mt-5 min-h-12 w-full border border-[var(--border)] px-4 font-mono-code text-xs tracking-wider text-[var(--text-faint)]"
            >
              HARDWARE CONNECTION UNAVAILABLE
            </button>
          </div>

          {/* Demo mode */}
          <div className="border border-[var(--peach)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center border border-[var(--peach)]/40 bg-[var(--peach)]/10">
                <span className="font-mono-code text-xl text-[var(--peach)]">
                  ▶
                </span>
              </div>

              <span className="border border-[var(--peach)]/40 bg-[var(--peach)]/10 px-2 py-1 font-mono-code text-[10px] text-[var(--peach)]">
                DEMO MODE
              </span>
            </div>

            <h2 className="font-display text-xl font-bold text-[var(--text)]">
              Simulated Scan
            </h2>

            <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
              Run a complete demo using a simulated 2014 Volkswagen Jetta SE.
              Explore diagnostic findings and repair recommendations without
              connecting hardware.
            </p>

            <div className="mt-5 border border-[var(--border)] bg-[var(--bg)] p-3">
              <p className="font-mono-code text-xs text-[var(--peach)]">
                DEMO VEHICLE
              </p>

              <p className="mt-1 font-display font-semibold text-[var(--text)]">
                2014 Volkswagen Jetta SE
              </p>

              <p className="mt-1 text-xs text-[var(--text-muted)]">
                1.8T · Synthetic VIN · P0420
              </p>
            </div>

            <button
              type="button"
              onClick={startDemoScan}
              disabled={scanning}
              className="mt-5 flex min-h-12 w-full items-center justify-center bg-[var(--peach)] px-4 font-mono-code text-xs font-bold tracking-wider text-[#12143A] transition-colors hover:bg-[#ffe0a4] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {scanning ? "SCANNING VEHICLE..." : "RUN DEMO SCAN →"}
            </button>
          </div>
        </div>

        {/* Scan progress */}
        {scanning && (
          <div className="mt-6 border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <p className="font-mono-code text-xs tracking-wider text-[var(--peach)]">
                DIAGNOSTIC SCAN
              </p>

              <p className="font-mono-code text-xs text-[var(--text-muted)]">
                {progress}%
              </p>
            </div>

            <div className="mt-4 h-2 w-full bg-[var(--bg)]">
              <div
                className="h-full bg-[var(--peach)] transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>

            <p className="mt-4 font-mono-code text-xs text-[var(--text-muted)]">
              {step}
            </p>
          </div>
        )}

        {error && (
          <div className="mt-6 border border-[var(--bad)] bg-[var(--bad)]/10 p-4">
            <p className="font-mono-code text-xs text-[var(--bad)]">
              SCAN ERROR
            </p>

            <p className="mt-2 text-sm text-[var(--text)]">{error}</p>

            <button
              type="button"
              onClick={startDemoScan}
              className="mt-4 font-mono-code text-xs text-[var(--peach)] hover:underline"
            >
              RETRY →
            </button>
          </div>
        )}

        <div className="mt-6 flex items-center gap-2 font-mono-code text-xs text-[var(--text-faint)]">
          <span className="h-2 w-2 bg-[var(--ok)]" />
          <span>DEMO DATA IS SIMULATED — NOT READ FROM A REAL VEHICLE</span>
        </div>
      </div>
    </main>
  );
}