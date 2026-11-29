"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { speedText, tempText } from "@/components/format";
import { ShareReport } from "@/components/ShareReport";
import { CodeChip, ErrorState, Loading, PageShell, Panel, primaryButton, secondaryButton, SeverityBadge, severityColor, Stat } from "@/components/ui";
import { UnsavedScanOffer } from "@/components/UnsavedScanOffer";
import type { Appraisal } from "@/lib/db/appraisals";
import type { TradeInConfidence } from "@/lib/rules/confidence";
import { distanceText, odometerText, voltsText } from "@/lib/rules/format";
import { MONITOR_PLAIN, plainForCode } from "@/lib/rules/plain";
import type { RedFlag, Units } from "@/lib/rules/types";
import { MONITOR_NAMES, type ScanResult } from "@/lib/scan/types";
import { SignedReport } from "./SignedReport";
import { VehicleForm } from "./VehicleForm";

type Findings = Appraisal & { confidence: TradeInConfidence | null; units: Units };

const STATE_LABEL = { complete: "✓ Complete", incomplete: "◔ Not finished", unsupported: "– Not supported" } as const;
const CONFIDENCE_COLOR = { low: "var(--bad)", medium: "var(--warn)", high: "var(--ok)" } as const;

function RedFlagCard({ flag, scan, units }: { flag: RedFlag; scan: ScanResult; units: Units }) {
  const km = scan.sinceCleared.distanceKm;
  const hero = flag.id === "RF-CLEARED-RECENT" && km !== null ? distanceText(km, units) : null;
  return (
    <li className="border-l-4 bg-[var(--surface)] p-4" style={{ borderColor: severityColor(flag.severity) }}>
      <SeverityBadge severity={flag.severity} />
      {hero && <p className="font-silkscreen mt-2 text-4xl uppercase text-[var(--peach)]">{hero}</p>}
      <h3 className="mt-2 text-lg font-semibold">{flag.title}</h3>
      <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">{flag.dealerText}</p>
      {flag.evidence.length > 0 && (
        <details className="group mt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-mono-code text-xs tracking-wider underline [&::-webkit-details-marker]:hidden">
            SHOW EVIDENCE
            <ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180" />
          </summary>
          <dl className="space-y-1 text-sm">
            {flag.evidence.map((e) => (
              <div key={e.label} className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-[var(--text-muted)]">{e.label}</dt>
                <dd className="font-mono-code">{e.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  );
}

export default function FindingsPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Findings | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(() => {
    setError(null);
    api<Findings>(`/appraisals/${id}`)
      .then(setData)
      .catch((err) => setError(asFailure(err)));
  }, [id]);

  useEffect(load, [load]);

  const home = { href: "/", label: "HOME" };
  const scanLink = (
    <Link href={`/appraisal/${id}/connect`} className={primaryButton}>
      SCAN THE CAR
    </Link>
  );

  if (error || !data) {
    return (
      <PageShell eyebrow="FINDINGS" title="SCAN RESULTS" back={home}>
        {error ? <ErrorState error={error} onRetry={load} /> : <Loading label="LOADING FINDINGS..." />}
      </PageShell>
    );
  }

  const { scan, vehicle, redFlags, confidence, recalls, units, scanError } = data;

  const unsaved = <UnsavedScanOffer appraisalId={id} onUploaded={load} />;

  if (!scan) {
    return (
      <PageShell eyebrow="FINDINGS" title="NO SCAN YET" back={home}>
        {scanError && (
          <p role="alert" className="border border-[var(--bad)] p-4">
            The last scan failed: {scanError.message} {scanError.action}
          </p>
        )}
        {unsaved}
        {scanLink}
      </PageShell>
    );
  }

  const monitors = MONITOR_NAMES.flatMap((name) => {
    const status = scan.monitors[name];
    return status ? [{ name, state: status.state }] : [];
  });
  const live = scan.live;
  const volts = live.moduleV ?? scan.adapter.voltage;
  const frame = scan.freezeFrame?.dtc ? scan.freezeFrame : null;
  const snapshot: Array<[string, string]> = [];
  if (frame?.speedKph !== undefined) snapshot.push(["SPEED", speedText(frame.speedKph, units)]);
  if (frame?.rpm !== undefined) snapshot.push(["RPM", String(Math.round(frame.rpm))]);
  if (frame?.coolantC !== undefined) snapshot.push(["COOLANT", tempText(frame.coolantC, units)]);
  if (frame?.loadPct !== undefined) snapshot.push(["ENGINE LOAD", `${Math.round(frame.loadPct)}%`]);

  return (
    <PageShell
      eyebrow="FINDINGS"
      title={vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model}` : "Vehicle not identified"}
      back={home}
    >
      {unsaved}
      <div>
        <p className="font-mono-code text-sm text-[var(--text-muted)]">
          {odometerText(data.userOdometerKm, units)}
          {vehicle?.engine.displacementL ? ` · ${vehicle.engine.displacementL} L` : ""}
        </p>
        <p className="mt-1 break-all font-mono-code text-sm">VIN {scan.vin.value ?? "not reported by this car"}</p>
        {vehicle?.source === "manual" && (
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Vehicle typed in by hand.{" "}
            <button type="button" onClick={() => setEditing(true)} className="min-h-11 underline">
              Change
            </button>
          </p>
        )}
        {scan.transport === "mock" && <p className="mt-2 text-sm font-semibold text-[var(--warn)]">Demo data, not a real vehicle.</p>}
        {!scan.complete && <p className="mt-2 text-sm text-[var(--warn)]">Partial scan: some checks did not run.</p>}
      </div>

      {(!vehicle || editing) && (
        <Panel title="Enter the vehicle">
          {!vehicle && (
            <p className="mb-3 text-sm text-[var(--text-muted)]">
              The car didn&apos;t give a VIN we could use. Enter the vehicle to check recalls and name it on the report.
            </p>
          )}
          {editing ? (
            <VehicleForm
              appraisalId={id}
              current={vehicle}
              onSaved={() => {
                setEditing(false);
                load();
              }}
            />
          ) : (
            <button type="button" onClick={() => setEditing(true)} className={`${secondaryButton} w-full`}>
              ENTER VEHICLE DETAILS
            </button>
          )}
        </Panel>
      )}

      {confidence && (
        <Panel>
          <p className="font-mono-code text-xs tracking-wider text-[var(--text-muted)]">TRADE-IN CONFIDENCE</p>
          <p className="font-display mt-1 text-3xl font-bold" style={{ color: CONFIDENCE_COLOR[confidence.level] }}>
            {confidence.label}
          </p>
          <ul className="mt-2 text-sm text-[var(--text-muted)]">
            {confidence.why.map((why) => (
              <li key={why}>{why}</li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="space-y-3">
        {scan.dtcs.length > 0 && (
          <Link href={`/appraisal/${id}/diagnosis`} className={`${primaryButton} w-full`}>
            SEE LIKELY REPAIRS & PARTS →
          </Link>
        )}
        <a href="#signed-report" className={`${scan.dtcs.length > 0 ? secondaryButton : primaryButton} w-full`}>
          SIGNED REPORT AND QR CODE ↓
        </a>
      </div>

      {redFlags && redFlags.length > 0 && (
        <section>
          <h2 className="font-display mb-3 text-xl font-bold">Red flags</h2>
          <ul className="space-y-3">
            {redFlags.map((flag) => (
              <RedFlagCard key={flag.id} flag={flag} scan={scan} units={units} />
            ))}
          </ul>
        </section>
      )}

      <Panel title="Fault codes">
        <p className="mb-3 text-sm">
          Check-engine light: <strong>{scan.mil.on ? "on" : "off"}</strong> at the time of this scan.
        </p>
        {scan.dtcs.length === 0 ? (
          <p className="text-[var(--text-muted)]">No fault codes reported.</p>
        ) : (
          <ul className="space-y-3">
            {scan.dtcs.map((dtc) => (
              <li key={`${dtc.kind}-${dtc.ecu}-${dtc.code}`} className="flex flex-wrap items-center gap-3">
                <CodeChip code={dtc.code} />
                <span className="font-mono-code text-xs uppercase text-[var(--text-muted)]">{dtc.kind}</span>
                <span className="w-full text-sm first-letter:uppercase">{plainForCode(dtc.code).title}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {snapshot.length > 0 && (
        <Panel title="Snapshot with the code">
          <p className="mb-3 text-sm text-[var(--text-muted)]">What the car recorded when it set {scan.freezeFrame?.dtc}.</p>
          <dl className="grid grid-cols-2 gap-3">
            {snapshot.map(([label, value]) => (
              <Stat key={label} label={label} value={value} />
            ))}
          </dl>
        </Panel>
      )}

      <Panel title="Self-tests">
        {monitors.length === 0 ? (
          <p className="text-[var(--text-muted)]">This car did not report its self-tests.</p>
        ) : (
          <ul className="grid gap-x-4 sm:grid-cols-2">
            {monitors.map(({ name, state }) => (
              <li key={name} className="flex justify-between gap-3 border-b border-[var(--border)] py-2 text-sm">
                <span className={state === "unsupported" ? "text-[var(--text-faint)]" : ""}>{MONITOR_PLAIN[name].label}</span>
                <span className="whitespace-nowrap font-mono-code text-xs">{STATE_LABEL[state]}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Live data">
        <dl className="grid grid-cols-2 gap-3">
          <Stat label="BATTERY / CHARGING" value={volts === null ? "Not reported" : voltsText(volts)} />
          <Stat label="COOLANT" value={live.coolantC === undefined ? "Not reported" : tempText(live.coolantC, units)} />
          <Stat label="RPM" value={live.rpm === undefined ? "Not reported" : String(live.rpm)} />
          <Stat label="ENGINE RUNNING" value={scan.engineRunning === null ? "Not reported" : scan.engineRunning ? "Yes" : "No"} />
        </dl>
      </Panel>

      <Panel title="Recalls">
        {!vehicle ? (
          <p className="text-[var(--text-muted)]">Recalls were not checked, because the vehicle isn&apos;t identified.</p>
        ) : recalls === null ? (
          <p className="text-[var(--text-muted)]">Recalls were not checked.</p>
        ) : recalls.length === 0 ? (
          <p className="text-[var(--text-muted)]">No recalls listed for this model in the available data.</p>
        ) : (
          <>
            <ul className="space-y-3">
              {recalls.map((recall) => (
                <li key={recall.campaignNumber}>
                  <p className="font-mono-code text-xs">
                    {recall.campaignNumber} · {recall.component}
                    {recall.source === "fixture" && " · DEMO DATA"}
                  </p>
                  <p className="mt-1 text-sm text-[var(--text-muted)]">{recall.summary}</p>
                  {recall.consequence && (
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">Risk: </span>
                      {recall.consequence}
                    </p>
                  )}
                  {recall.remedy && (
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">Remedy: </span>
                      {recall.remedy}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              These are recalls listed for this vehicle's model and year. They may already have been repaired and are not confirmed for this specific VIN.
            </p>
          </>
        )}
        <p className="mt-3 text-sm">
          Verify recalls through the official Canadian database:{" "}
          <a
            className="underline"
            href="https://recalls-rappels.canada.ca/en"
            target="_blank"
            rel="noreferrer"
          >
            Transport Canada recalls
          </a>
        </p>
      </Panel>

      {/* With fault codes, sharing is on the estimate screen, after the repairs are costed. */}
      {scan.dtcs.length === 0 && <ShareReport appraisalId={id} />}

      <div id="signed-report">
        <SignedReport appraisalId={id} />
      </div>

      <Link href={`/appraisal/${id}/drive`} className={`${secondaryButton} w-full`}>
        TEST DRIVE
      </Link>

      <Link href={`/appraisal/${id}/connect`} className="inline-flex min-h-11 items-center font-mono-code text-xs underline">
        SCAN AGAIN
      </Link>
    </PageShell>
  );
}
