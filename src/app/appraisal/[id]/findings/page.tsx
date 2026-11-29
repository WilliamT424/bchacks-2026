"use client";

import {
  Car,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  OctagonAlert,
  QrCode as QrCodeIcon,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { AskAboutCar } from "@/components/AskAboutCar";
import { CodeStatusKey } from "@/components/CodeStatusKey";
import { speedText, tempText } from "@/components/format";
import { EmissionsReadiness } from "@/components/EmissionsReadiness";
import { codeAnchor, recallAnchor, RecallLinks, recallLookupText } from "@/components/RecallLinks";
import { ShareReport } from "@/components/ShareReport";
import {
  CodeChip,
  ErrorState,
  ghostButton,
  IconTile,
  Loading,
  navButton,
  Notice,
  PageShell,
  Panel,
  Pill,
  primaryButton,
  Row,
  Rows,
  secondaryButton,
  SectionHeader,
  SeverityBadge,
  Spinner,
  StatTile,
  tintedButton,
  VinDisplay,
} from "@/components/ui";
import { UnsavedScanOffer } from "@/components/UnsavedScanOffer";
import type { Appraisal } from "@/lib/db/appraisals";
import type { BodyVinCheck } from "@/lib/report/bodyVin";
import type { TradeInConfidence } from "@/lib/rules/confidence";
import { emissionsReadiness } from "@/lib/rules/emissions";
import { distanceShort, odometerText, voltsText } from "@/lib/rules/format";
import type { DrivingGuidance } from "@/lib/rules/monitorHints";
import { MONITOR_PLAIN, plainForCode } from "@/lib/rules/plain";
import { CODE_STATUS } from "@/lib/rules/codeStatus";
import type { RedFlag, Units } from "@/lib/rules/types";
import { codesUnread } from "@/lib/rules/unread";
import { MONITOR_NAMES, type ScanResult } from "@/lib/scan/types";
import { DoorVin } from "./DoorVin";
import { Photos } from "./Photos";
import { RepairCompare } from "./RepairCompare";
import { DrivingHelp } from "./DrivingHelp";
import { SignedReport } from "./SignedReport";
import { useSignedReport } from "./useSignedReport";
import { VehicleForm } from "./VehicleForm";

type Findings = Appraisal & {
  confidence: TradeInConfidence | null;
  units: Units;
  bodyVinCheck: BodyVinCheck | null;
  monitorHints: DrivingGuidance | null;
};

// Status is icon shape and a word as well as colour (severity is never colour alone).
const MONITOR_STATE = {
  complete: { label: "Complete", Icon: CircleCheck, color: "var(--ok)" },
  incomplete: { label: "Not finished", Icon: CircleDashed, color: "var(--warn)" },
} as const;
const CONFIDENCE = {
  low: { Icon: OctagonAlert, color: "var(--bad)" },
  medium: { Icon: TriangleAlert, color: "var(--warn)" },
  high: { Icon: ShieldCheck, color: "var(--ok)" },
} as const;
const KIND_TONE = { stored: "warn", pending: "info", permanent: "bad" } as const;
const NOT_REPORTED = "—";

// "83 °C" → a big "83" and a small "°C", the way Health shows a reading.
function reading(text: string): { value: string; unit?: string } {
  const space = text.lastIndexOf(" ");
  return space > 0 ? { value: text.slice(0, space), unit: text.slice(space + 1) } : { value: text };
}

// Rows with a hairline above, inset from the left like an iOS grouped list.
const hairline = "ml-4 border-t-[0.5px] border-separator pr-4";

function RedFlagCard({ flag, scan, units }: { flag: RedFlag; scan: ScanResult; units: Units }) {
  const km = scan.sinceCleared.distanceKm;
  const hero = flag.id === "RF-CLEARED-RECENT" && km !== null ? reading(distanceShort(km, units)) : null;
  return (
    <li className="overflow-hidden rounded-lg bg-surface">
      <div className="p-4">
        <SeverityBadge severity={flag.severity} />
        {hero && (
          <p className="font-rounded tnum text-display mt-3 text-[48px] font-bold leading-[52px] tracking-tight">
            {hero.value}
            {hero.unit && <span className="ml-1.5 text-title2 font-semibold text-muted">{hero.unit}</span>}
          </p>
        )}
        <h3 className={`text-headline ${hero ? "mt-1" : "mt-2.5"}`}>{flag.title}</h3>
        <p className="mt-1 text-[15px] leading-[21px] text-muted">{flag.dealerText}</p>
      </div>
      {flag.evidence.length > 0 && (
        <details className="group">
          <summary className={`${hairline} flex min-h-12 cursor-pointer items-center justify-between gap-3 text-[17px] text-accent`}>
            Evidence
            <ChevronDown size={20} aria-hidden className="shrink-0 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <dl className="pb-1">
            {flag.evidence.map((e) => (
              <div key={e.label} className={`${hairline} flex items-baseline justify-between gap-4 py-3 text-[15px] leading-5`}>
                <dt>{e.label}</dt>
                <dd className="tnum text-right text-muted">{e.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </li>
  );
}

function Count({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex flex-col-reverse justify-end rounded-md bg-surface-2 px-3 py-3">
      <dt className="mt-0.5 text-[13px] leading-[18px] text-muted">{label}</dt>
      <dd className="font-rounded tnum text-[28px] font-bold leading-8 tracking-tight" style={color ? { color } : undefined}>
        {value}
      </dd>
    </div>
  );
}

function Confidence({ confidence }: { confidence: TradeInConfidence }) {
  const { Icon, color } = CONFIDENCE[confidence.level];
  return (
    <>
      <p className="text-[15px] font-semibold text-muted">Trade-in confidence</p>
      <p className="font-rounded text-display mt-0.5 flex items-center gap-2 text-title1" style={{ color }}>
        <Icon size={26} strokeWidth={2.25} aria-hidden className="shrink-0" />
        {confidence.label}
      </p>
      {confidence.why.length > 0 && (
        <ul className="mt-2.5 list-disc space-y-1 pl-5 text-[15px] leading-5 text-muted marker:text-faint">
          {confidence.why.map((why) => (
            <li key={why}>{why}</li>
          ))}
        </ul>
      )}
    </>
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

  const signed = useSignedReport(id, data?.scan ? data.updatedAt : undefined);

  // One tap from the toolbar signs (if needed) and shows the QR code.
  async function showReport() {
    if (signed.report === null) await signed.create();
    requestAnimationFrame(() => document.getElementById("signed-report")?.scrollIntoView({ behavior: "smooth" }));
  }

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
      <PageShell
        steps={{ appraisalId: id, current: "findings" }}
        title="No scan yet"
        back={home}
        footer={
          <Link href={`/appraisal/${id}/connect`} className={primaryButton}>
            Scan the car
          </Link>
        }
      >
        {scanError && (
          <Notice tone="bad" role="alert">
            The last scan failed: {scanError.message} {scanError.action}
          </Notice>
        )}
        {unsaved}
        <div className="flex flex-col items-center rounded-lg bg-surface px-5 py-8 text-center">
          <IconTile color="var(--surface-3)">
            <Car size={18} aria-hidden />
          </IconTile>
          <h2 className="mt-3 text-headline">Scan the car to see findings</h2>
          <p className="mt-1 max-w-xs text-[15px] leading-5 text-muted">
            Fault codes, warning signs and recalls show up here after the scan.
          </p>
        </div>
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
  const unread = codesUnread(scan);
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
        <Link href={`/appraisal/${id}/connect`} className={navButton}>
          <RotateCcw size={18} aria-hidden />
          Scan again
        </Link>
      }
      footer={
        <>
          <button
            type="button"
            onClick={showReport}
            disabled={signed.busy || signed.report === undefined}
            className={hasCodes ? secondaryButton : primaryButton}
          >
            {signed.busy ? <Spinner /> : <QrCodeIcon size={20} aria-hidden />}
            {signed.busy ? "Signing…" : signed.report ? "Show QR" : "Sign report"}
          </button>
          {hasCodes && (
            <Link href={`/appraisal/${id}/diagnosis`} className={primaryButton}>
              Repairs &amp; parts
            </Link>
          )}
        </>
      }
    >
      {unsaved}

      {(scan.transport === "mock" || !scan.complete || unread) && (
        <div className="space-y-2">
          {scan.transport === "mock" && <Notice tone="warn">Demo data, not a real vehicle.</Notice>}
          {!scan.complete && <Notice tone="warn">Partial scan: some checks did not run.</Notice>}
          {unread && <Notice tone="warn">Some checks couldn&apos;t be read. Scan the car again.</Notice>}
        </div>
      )}

      {(!vehicle || editing) && (
        <Panel title="Enter the vehicle">
          {!vehicle && (
            <p className="mb-4 text-[15px] leading-5 text-muted">
              The car didn&apos;t give a VIN we could use. Enter the vehicle to check recalls and name it on the report.
            </p>
          )}
          {editing ? (
            <>
              <VehicleForm
                appraisalId={id}
                current={vehicle}
                onSaved={() => {
                  setEditing(false);
                  load();
                }}
              />
              <button type="button" onClick={() => setEditing(false)} className={`${ghostButton} mt-2 w-full`}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className={`${tintedButton} w-full`}>
              <Car size={20} aria-hidden />
              Enter vehicle details
            </button>
          )}
        </Panel>
      )}

      <section aria-label="Summary" className="rounded-lg bg-surface p-4">
        {confidence && <Confidence confidence={confidence} />}
        <dl className={`grid grid-cols-3 gap-2.5 ${confidence ? "mt-4" : ""}`}>
          <Count
            label={flags.length === 1 ? "Red flag" : "Red flags"}
            value={String(flags.length)}
            color={flags.some((f) => f.severity === "high") ? "var(--bad)" : undefined}
          />
          <Count
            label={scan.dtcs.length === 1 ? "Fault code" : "Fault codes"}
            value={unread && !hasCodes ? NOT_REPORTED : String(scan.dtcs.length)}
            color={scan.dtcs.length > 0 ? "var(--warn)" : undefined}
          />
          <Count label="Self-tests done" value={supported.length ? `${completeCount}/${supported.length}` : NOT_REPORTED} />
        </dl>
      </section>

      {flags.length > 0 && (
        <section>
          <SectionHeader title="Red flags" aside={flags.length} />
          <ul className="space-y-3">
            {flags.map((flag) => (
              <RedFlagCard key={flag.id} flag={flag} scan={scan} units={units} />
            ))}
          </ul>
        </section>
      )}

      <AskAboutCar appraisalId={id} />

      <Panel title="Fault codes" aside={scan.dtcs.length || undefined} note="The check-engine light is as it was during this scan." flush>
        <Rows>
          <Row label="Check-engine light" value={<Pill tone={scan.mil.on ? "bad" : "neutral"}>{scan.mil.on ? "On" : unread ? "Not confirmed" : "Off"}</Pill>} />
          {!hasCodes ? (
            <Row label={<span className="text-muted">{unread ? "Fault codes weren't fully read." : "No fault codes reported."}</span>} />
          ) : (
            scan.dtcs.map((dtc) => (
              <Row
                key={`${dtc.kind}-${dtc.ecu}-${dtc.code}`}
                icon={<CodeChip code={dtc.code} />}
                label={
                  <span id={codeAnchor(dtc.code)} className="block scroll-mt-24 first-letter:uppercase">
                    {plainForCode(dtc.code).title}
                  </span>
                }
                value={<Pill tone={KIND_TONE[dtc.kind]}>{CODE_STATUS[dtc.kind].label}</Pill>}
              />
            ))
          )}
        </Rows>
      </Panel>

      <CodeStatusKey kinds={scan.dtcs.map((dtc) => dtc.kind)} />

      {snapshot.length > 0 && (
        <Panel title="Snapshot with the code" note={`What the car recorded when it set ${scan.freezeFrame?.dtc}.`}>
          <dl className="grid grid-cols-2 gap-3">
            {snapshot.map(([label, value]) => (
              <StatTile key={label} label={label} {...reading(value)} />
            ))}
          </dl>
        </Panel>
      )}

      <EmissionsReadiness {...emissionsReadiness(scan, vehicle?.year ?? null)} />

      <Panel
        title="Self-tests"
        aside={supported.length ? `${completeCount} of ${supported.length} done` : undefined}
        note={unsupported > 0 ? `${unsupported} more not supported by this car. That's normal for some models.` : undefined}
        flush={supported.length > 0}
      >
        {supported.length === 0 ? (
          <p className="text-muted">This car did not report its self-tests.</p>
        ) : (
          <Rows icons>
            {supported.map(({ name, state }) => {
              const { label, Icon, color } = MONITOR_STATE[state];
              return (
                <Row
                  key={name}
                  icon={
                    <span className="flex w-[30px] justify-center" style={{ color }}>
                      <Icon size={22} aria-hidden />
                    </span>
                  }
                  label={MONITOR_PLAIN[name].label}
                  value={
                    <span className="text-[15px]" style={state === "incomplete" ? { color } : undefined}>
                      {label}
                    </span>
                  }
                />
              );
            })}
          </Rows>
        )}
      </Panel>

      {data.monitorHints && <DrivingHelp guidance={data.monitorHints} />}

      <Panel title="Live data" note="“—” means this car didn't report it.">
        <dl className="grid grid-cols-2 gap-3">
          <StatTile label="Battery / charging" {...reading(volts === null ? NOT_REPORTED : voltsText(volts))} />
          <StatTile label="Coolant" {...reading(live.coolantC === undefined ? NOT_REPORTED : tempText(live.coolantC, units))} />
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
            {vehicle && recalls && <span className="mb-1 block">{recallLookupText(recalls, data.recallsCheckedAt)}</span>}
            {vehicle && recalls && recalls.length > 0 && (
              <span className="mb-1 block">
                These are listed for this vehicle&apos;s model and year. They may already have been repaired and are not confirmed for
                this specific VIN.
              </span>
            )}
            Verify recalls through the official Canadian database:{" "}
            <a
              className="font-medium text-accent underline underline-offset-2"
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
                label={
                  <span id={recallAnchor(recall.campaignNumber)} className="block scroll-mt-24 font-semibold">
                    {recall.component}
                  </span>
                }
                detail={
                  <>
                    <span translate="no" className="font-mono-code text-[13px]">
                      {recall.campaignNumber}
                    </span>
                    {recall.source === "fixture" && " · Demo data"}
                    <span className="mt-1.5 block">{recall.summary}</span>
                    {recall.consequence && (
                      <span className="mt-1.5 block text-fg">
                        <span className="font-semibold">Risk: </span>
                        {recall.consequence}
                      </span>
                    )}
                    {recall.remedy && (
                      <span className="mt-1.5 block text-fg">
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

      {vehicle && <RecallLinks recalls={recalls} codes={scan.dtcs} checkedAt={data.recallsCheckedAt} />}

      {/* With fault codes, sharing is on the estimate screen, after the repairs are costed. */}
      {!hasCodes && <ShareReport appraisalId={id} />}

      <DoorVin appraisalId={id} check={data.bodyVinCheck} onChanged={load} />

      <Photos appraisalId={id} />

      <SignedReport state={signed} />

      <RepairCompare appraisalId={id} reportId={signed.report?.reportId ?? null} scan={scan} />

      <Panel flush>
        <Rows icons>
          <Row
            href={`/appraisal/${id}/drive`}
            icon={
              <IconTile>
                <Car size={18} aria-hidden />
              </IconTile>
            }
            label="Test drive"
            detail="Record a drive and check it for problems."
          />
          <Row
            href={`/appraisal/${id}/handoff`}
            icon={
              <IconTile>
                <Wrench size={18} aria-hidden />
              </IconTile>
            }
            label="Inspection packet"
            detail="Print or save this scan for a mechanic."
          />
        </Rows>
      </Panel>
    </PageShell>
  );
}
