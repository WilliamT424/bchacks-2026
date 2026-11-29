"use client";

import { Car, ChevronRight, CircleCheck, CircleDashed, QrCode as QrCodeIcon, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { speedText, tempText } from "@/components/format";
import { ShareReport } from "@/components/ShareReport";
import {
  CodeChip,
  ErrorState,
  ghostButton,
  Loading,
  Notice,
  PageShell,
  Panel,
  Pill,
  primaryButton,
  Row,
  Rows,
  secondaryButton,
  SeverityBadge,
  severityColor,
  StatTile,
  VinDisplay,
} from "@/components/ui";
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

const MONITOR_STATE = {
  complete: { label: "Complete", Icon: CircleCheck, color: "var(--ok)" },
  incomplete: { label: "Not finished", Icon: CircleDashed, color: "var(--warn)" },
} as const;
const CONFIDENCE_TONE = { low: "bad", medium: "warn", high: "ok" } as const;
const KIND = {
  stored: { label: "Stored", tone: "warn" },
  pending: { label: "Pending", tone: "info" },
  permanent: { label: "Permanent", tone: "bad" },
} as const;
const NOT_REPORTED = "—";

function RedFlagCard({ flag, scan, units }: { flag: RedFlag; scan: ScanResult; units: Units }) {
  const km = scan.sinceCleared.distanceKm;
  const hero = flag.id === "RF-CLEARED-RECENT" && km !== null ? distanceText(km, units) : null;
  return (
    <li className="overflow-hidden rounded-md border border-separator bg-surface shadow-card">
      <div className="border-l-4 p-4" style={{ borderColor: severityColor(flag.severity) }}>
        <SeverityBadge severity={flag.severity} />
        {hero && <p className="font-silkscreen tnum mt-3 text-4xl uppercase text-peach">{hero}</p>}
        <h3 className="mt-2 text-[17px] font-semibold leading-snug">{flag.title}</h3>
        <p className="mt-1 text-[15px] leading-6 text-muted">{flag.dealerText}</p>
        {flag.evidence.length > 0 && (
          <details className="group mt-3">
            <summary className={`${ghostButton} -ml-2 cursor-pointer`}>
              <ChevronRight size={18} aria-hidden className="transition-transform duration-150 group-open:rotate-90" />
              Evidence
            </summary>
            <dl className="mt-2 divide-y divide-separator rounded-sm bg-surface-2">
              {flag.evidence.map((e) => (
                <div key={e.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2.5 text-[15px]">
                  <dt className="text-muted">{e.label}</dt>
                  <dd className="tnum font-medium">{e.value}</dd>
                </div>
              ))}
            </dl>
          </details>
        )}
      </div>
    </li>
  );
}

function Count({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex flex-col-reverse px-2 py-3 text-center">
      <dt className="mt-0.5 text-[13px] text-muted">{label}</dt>
      <dd className="tnum text-2xl font-semibold tracking-tight" style={color ? { color } : undefined}>
        {value}
      </dd>
    </div>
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

  const home = { href: "/", label: "Home" };

  if (error || !data) {
    return (
      <PageShell steps={{ appraisalId: id, current: "findings" }} title="Findings" back={home}>
        {error ? <ErrorState error={error} onRetry={load} /> : <Loading label="Loading findings…" />}
      </PageShell>
    );
  }

  const { scan, vehicle, redFlags, confidence, recalls, units, scanError } = data;

  const unsaved = <UnsavedScanOffer appraisalId={id} onUploaded={load} />;

  if (!scan) {
    return (
      <PageShell steps={{ appraisalId: id, current: "findings" }} title="No scan yet" back={home}>
        {scanError && (
          <Notice tone="bad" role="alert">
            The last scan failed: {scanError.message} {scanError.action}
          </Notice>
        )}
        {unsaved}
        <Link href={`/appraisal/${id}/connect`} className={`${primaryButton} w-full`}>
          Scan the car
        </Link>
      </PageShell>
    );
  }

  const supported = MONITOR_NAMES.flatMap((name) => {
    const status = scan.monitors[name];
    return status && status.state !== "unsupported" ? [{ name, state: status.state }] : [];
  });
  const unsupported = MONITOR_NAMES.filter((name) => scan.monitors[name]?.state === "unsupported").length;
  const completeCount = supported.filter((m) => m.state === "complete").length;
  const flags = redFlags ?? [];
  const live = scan.live;
  const volts = live.moduleV ?? scan.adapter.voltage;
  const hasCodes = scan.dtcs.length > 0;
  const frame = scan.freezeFrame?.dtc ? scan.freezeFrame : null;
  const snapshot: Array<[string, string]> = [];
  if (frame?.speedKph !== undefined) snapshot.push(["Speed", speedText(frame.speedKph, units)]);
  if (frame?.rpm !== undefined) snapshot.push(["Engine speed", `${Math.round(frame.rpm).toLocaleString()} rpm`]);
  if (frame?.coolantC !== undefined) snapshot.push(["Coolant", tempText(frame.coolantC, units)]);
  if (frame?.loadPct !== undefined) snapshot.push(["Engine load", `${Math.round(frame.loadPct)}%`]);

  return (
    <PageShell steps={{ appraisalId: id, current: "findings" }}
      title={vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model}` : "Vehicle not identified"}
      subtitle={
        <>
          <span className="tnum">
            {odometerText(data.userOdometerKm, units)}
            {vehicle?.engine.displacementL ? ` · ${vehicle.engine.displacementL} L` : ""}
          </span>
          <span className="mt-1 block">VIN {scan.vin.value ? <VinDisplay vin={scan.vin.value} /> : "not reported by this car"}</span>
          {vehicle?.source === "manual" && (
            <span className="mt-1 flex items-center gap-1">
              Vehicle typed in by hand.
              <button type="button" onClick={() => setEditing(true)} className={`${ghostButton} -my-2`}>
                Change
              </button>
            </span>
          )}
        </>
      }
      back={home}
      action={
        <Link href={`/appraisal/${id}/connect`} className={ghostButton}>
          <RotateCcw size={18} aria-hidden />
          Scan again
        </Link>
      }
      footer={
        hasCodes ? (
          <>
            <a href="#signed-report" className={secondaryButton}>
              <QrCodeIcon size={20} aria-hidden />
              Report &amp; QR
            </a>
            <Link href={`/appraisal/${id}/diagnosis`} className={primaryButton}>
              Repairs &amp; parts
            </Link>
          </>
        ) : (
          <a href="#signed-report" className={primaryButton}>
            <QrCodeIcon size={20} aria-hidden />
            Signed report &amp; QR
          </a>
        )
      }
    >
      {unsaved}

      {(scan.transport === "mock" || !scan.complete) && (
        <div className="space-y-2">
          {scan.transport === "mock" && <Notice tone="warn">Demo data, not a real vehicle.</Notice>}
          {!scan.complete && <Notice tone="warn">Partial scan: some checks did not run.</Notice>}
        </div>
      )}

      {(!vehicle || editing) && (
        <Panel title="Enter the vehicle">
          {!vehicle && (
            <p className="mb-3 text-[15px] leading-6 text-muted">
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
              <Car size={20} aria-hidden />
              Enter vehicle details
            </button>
          )}
        </Panel>
      )}

      <section aria-label="Summary" className="overflow-hidden rounded-md border border-separator bg-surface shadow-card">
        {confidence && (
          <div className="p-4">
            <p className="text-[13px] font-medium text-muted">Trade-in confidence</p>
            <p className="mt-1 flex items-center gap-2.5 text-[28px] font-bold tracking-tight">
              <span aria-hidden className="h-3 w-3 rounded-full" style={{ background: `var(--${CONFIDENCE_TONE[confidence.level]})` }} />
              {confidence.label}
            </p>
            {confidence.why.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-6 text-muted marker:text-faint">
                {confidence.why.map((why) => (
                  <li key={why}>{why}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <dl className={`grid grid-cols-3 divide-x divide-separator ${confidence ? "border-t border-separator" : ""}`}>
          <Count
            label={flags.length === 1 ? "Red flag" : "Red flags"}
            value={String(flags.length)}
            color={flags.some((f) => f.severity === "high") ? "var(--bad)" : undefined}
          />
          <Count
            label={scan.dtcs.length === 1 ? "Fault code" : "Fault codes"}
            value={String(scan.dtcs.length)}
            color={scan.dtcs.length > 0 ? "var(--warn)" : undefined}
          />
          <Count label="Self-tests done" value={supported.length ? `${completeCount}/${supported.length}` : NOT_REPORTED} />
        </dl>
      </section>

      {flags.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-xl font-semibold tracking-tight">Red flags</h2>
          <ul className="space-y-3">
            {flags.map((flag) => (
              <RedFlagCard key={flag.id} flag={flag} scan={scan} units={units} />
            ))}
          </ul>
        </section>
      )}

      <Panel title="Fault codes" aside={scan.dtcs.length || undefined} note="The check-engine light is as it was during this scan." flush>
        <Rows>
          <Row label="Check-engine light" value={<Pill tone={scan.mil.on ? "bad" : "neutral"}>{scan.mil.on ? "On" : "Off"}</Pill>} />
          {!hasCodes ? (
            <Row label={<span className="text-muted">No fault codes reported.</span>} />
          ) : (
            scan.dtcs.map((dtc) => (
              <Row
                key={`${dtc.kind}-${dtc.ecu}-${dtc.code}`}
                icon={<CodeChip code={dtc.code} />}
                label={<span className="block first-letter:uppercase">{plainForCode(dtc.code).title}</span>}
                value={<Pill tone={KIND[dtc.kind].tone}>{KIND[dtc.kind].label}</Pill>}
              />
            ))
          )}
        </Rows>
      </Panel>

      {snapshot.length > 0 && (
        <Panel title="Snapshot with the code" note={`What the car recorded when it set ${scan.freezeFrame?.dtc}.`}>
          <dl className="grid grid-cols-2 gap-3">
            {snapshot.map(([label, value]) => (
              <StatTile key={label} label={label} value={value} />
            ))}
          </dl>
        </Panel>
      )}

      <Panel
        title="Self-tests"
        aside={supported.length ? `${completeCount} of ${supported.length} done` : undefined}
        note={unsupported > 0 ? `${unsupported} more not supported by this car. That's normal for some models.` : undefined}
        flush={supported.length > 0}
      >
        {supported.length === 0 ? (
          <p className="text-muted">This car did not report its self-tests.</p>
        ) : (
          <ul className="divide-y divide-separator">
            {supported.map(({ name, state }) => {
              const { label, Icon, color } = MONITOR_STATE[state];
              return (
                <li key={name} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-[16px]">{MONITOR_PLAIN[name].label}</span>
                  <span className="flex items-center gap-1.5 whitespace-nowrap text-[15px]" style={{ color }}>
                    <Icon size={18} aria-hidden />
                    {label}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Live data" note="“—” means this car didn't report it.">
        <dl className="grid grid-cols-2 gap-3">
          <StatTile label="Battery / charging" value={volts === null ? NOT_REPORTED : voltsText(volts)} />
          <StatTile label="Coolant" value={live.coolantC === undefined ? NOT_REPORTED : tempText(live.coolantC, units)} />
          <StatTile
            label="Engine speed"
            value={live.rpm === undefined ? NOT_REPORTED : live.rpm.toLocaleString()}
            unit={live.rpm === undefined ? undefined : "rpm"}
          />
          <StatTile label="Engine running" value={scan.engineRunning === null ? NOT_REPORTED : scan.engineRunning ? "Yes" : "No"} />
        </dl>
      </Panel>

      <Panel
        title="Recalls"
        aside={recalls?.length || undefined}
        flush={!!vehicle && !!recalls && recalls.length > 0}
        note={
          <>
            {vehicle && recalls && recalls.length > 0 && (
              <span className="mb-1 block">
                These are listed for this vehicle&apos;s model and year. They may already have been repaired and are not confirmed for
                this specific VIN.
              </span>
            )}
            Verify recalls through the official Canadian database:{" "}
            <a
              className="font-medium text-peach underline underline-offset-2"
              href="https://recalls-rappels.canada.ca/en"
              target="_blank"
              rel="noreferrer"
            >
              Transport Canada recalls
            </a>
          </>
        }
      >
        {!vehicle ? (
          <p className="text-muted">Recalls were not checked, because the vehicle isn&apos;t identified.</p>
        ) : recalls === null ? (
          <p className="text-muted">Recalls were not checked.</p>
        ) : recalls.length === 0 ? (
          <p className="text-muted">No recalls listed for this model in the available data.</p>
        ) : (
          <Rows>
            {recalls.map((recall) => (
              <Row
                key={recall.campaignNumber}
                label={<span className="font-semibold">{recall.component}</span>}
                detail={
                  <>
                    <span translate="no" className="font-mono-code">
                      {recall.campaignNumber}
                    </span>
                    {recall.source === "fixture" && " · Demo data"}
                    <span className="mt-1 block text-[15px] leading-6">{recall.summary}</span>
                    {recall.consequence && (
                      <span className="mt-1 block text-[15px] leading-6 text-fg">
                        <span className="font-semibold">Risk: </span>
                        {recall.consequence}
                      </span>
                    )}
                    {recall.remedy && (
                      <span className="mt-1 block text-[15px] leading-6 text-fg">
                        <span className="font-semibold">Remedy: </span>
                        {recall.remedy}
                      </span>
                    )}
                  </>
                }
              />
            ))}
          </Rows>
        )}
      </Panel>

      {/* With fault codes, sharing is on the estimate screen, after the repairs are costed. */}
      {!hasCodes && <ShareReport appraisalId={id} />}

      <SignedReport appraisalId={id} />

      <Link href={`/appraisal/${id}/drive`} className={`${secondaryButton} w-full`}>
        <Car size={20} aria-hidden />
        Test drive
      </Link>
    </PageShell>
  );
}
