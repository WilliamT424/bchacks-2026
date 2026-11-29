// PLAN.md §16.6 S8: the customer's report. Public, plain language, dark on screen and light on paper (tokens.css).
// Rendered on the server from buildReportData(), which holds no customer name, VIN, base value or dealer text.
import { Car, ChevronDown, CircleDashed, Eye, Info, Link2Off, OctagonAlert, ShieldCheck, SquareArrowOutUpRight, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { CodeStatusKey } from "@/components/CodeStatusKey";
import { formatPrice, formatWholeMoney } from "@/components/format";
import { EmissionsReadiness } from "@/components/EmissionsReadiness";
import { ReadOnlyNote } from "@/components/ReadOnlyNote";
import { CodeChip, Notice, PageShell, Panel, SectionHeader, SeverityBadge } from "@/components/ui";
import { APP_NAME } from "@/lib/brand";
import { buildReportData, type ReportData } from "@/lib/db/report";
import { errorEntry } from "@/lib/errors/catalog";
import { CODE_STATUS } from "@/lib/rules/codeStatus";
import { odometerText } from "@/lib/rules/format";
import { plainForCode } from "@/lib/rules/plain";
import { PrintButton, ReportActions } from "./ReportActions";

export const dynamic = "force-dynamic";
// The address is the key to the report, so keep it out of search results.
export const metadata: Metadata = { title: "Your vehicle check", robots: { index: false, follow: false } };

const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

// How soon to act, as an icon and words (never colour alone).
const URGENCY = {
  safety: { Icon: OctagonAlert, className: "text-bad" },
  soon: { Icon: TriangleAlert, className: "text-warn" },
  monitor: { Icon: Eye, className: "text-info" },
  cosmetic: { Icon: Info, className: "text-muted" },
} as const;


// A hairline across the top of a block inside a card, inset like iOS.
const hairlineTop = "relative before:absolute before:left-4 before:right-0 before:top-0 before:h-[0.5px] before:bg-separator";

function Unavailable({ reason }: { reason: "not_found" | "expired" | "revoked" }) {
  const message = reason === "not_found" ? "This report link doesn't exist." : errorEntry(reason).message;
  const action = {
    not_found: "Check the link, or ask the dealer for a new one.",
    expired: null,
    revoked: errorEntry("revoked").action,
  }[reason];
  return (
    <PageShell title="Report unavailable" subtitle={APP_NAME}>
      <div className="flex flex-col items-center rounded-lg bg-surface px-6 py-10 text-center">
        <Link2Off size={44} strokeWidth={1.75} aria-hidden className="text-muted" />
        <p className="mt-4 text-title3">{message}</p>
        {action && <p className="mt-2 max-w-sm text-[15px] leading-5 text-muted">{action}</p>}
      </div>
    </PageShell>
  );
}

/** A plain list of sentences as inset rows. */
function Lines({ items }: { items: string[] }) {
  return (
    <ul className="ios-rows">
      {items.map((item) => (
        <li key={item} className="px-4 py-3 text-[17px] leading-[22px]">
          {item}
        </li>
      ))}
    </ul>
  );
}

function Report({ report }: { report: ReportData }) {
  const { vehicle, costs, offer, recalls, couldntCheck } = report;
  const whole = (amount: number) => formatWholeMoney(amount, report.currency);
  const range = (r: { low: number; high: number }) => `${whole(r.low)} – ${whole(r.high)}`;
  const summary = [report.headline, report.summary].filter((line): line is string => Boolean(line));
  const unchecked = [
    ...(couldntCheck.unfinishedSelfTests.length > 0 ? [`These self-tests had not finished: ${couldntCheck.unfinishedSelfTests.join(", ")}.`] : []),
    ...couldntCheck.notes,
  ];

  return (
    <PageShell title="Your vehicle check" subtitle={`${APP_NAME} report · ${date(report.scannedAt ?? report.generatedAt)}`} footer={<PrintButton />}>
      <section aria-label="Vehicle" className="space-y-3">
        <div className="flex items-center gap-4 rounded-lg bg-surface p-4">
          <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-surface-2 text-fg">
            <Car size={28} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="text-title3">
              {vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() : "Vehicle not identified"}
            </p>
            <p className="tnum mt-0.5 text-[15px] leading-5 text-muted">Odometer {odometerText(report.odometerKm, report.units)}</p>
          </div>
        </div>
        {report.demoData && <Notice tone="warn">This report includes demo data. It may not describe a real vehicle or real prices.</Notice>}
        {report.notice && <Notice tone="info">{report.notice}</Notice>}
        <ReadOnlyNote />
      </section>

      {(summary.length > 0 || report.confidence) && (
        <Panel title="Summary" flush>
          {summary.length > 0 && (
            <div className="space-y-3 p-4 text-[17px] leading-[24px]">
              {summary.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          )}
          {report.confidence && (
            <dl className={summary.length > 0 ? hairlineTop : ""}>
              <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                <dt className="text-[17px]">Trade-in confidence</dt>
                <dd className="text-[17px] text-muted">{report.confidence.label}</dd>
              </div>
            </dl>
          )}
        </Panel>
      )}

      {report.redFlags.length > 0 && (
        <Panel title="Worth knowing" aside={report.redFlags.length} flush>
          <ul className="ios-rows">
            {report.redFlags.map((flag) => (
              <li key={flag.id} className="px-4 py-3.5">
                <SeverityBadge severity={flag.severity} />
                <p className="mt-2 text-[17px] leading-[22px]">{flag.text}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <section>
        <SectionHeader title="What we found" aside={report.findings.length || undefined} />
        {report.findings.length === 0 ? (
          <p className="rounded-lg bg-surface p-4 text-[17px] text-muted">No repair details are listed in this report.</p>
        ) : (
          <ul className="space-y-3">
            {report.findings.map((finding) => {
              const urgency = URGENCY[finding.urgency];
              return (
                <li key={finding.code} className="overflow-hidden rounded-lg bg-surface">
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-headline first-letter:uppercase">{plainForCode(finding.code).title}</h3>
                      <span className="sr-only">Code</span>
                      <CodeChip code={finding.code} />
                    </div>
                    <p className="mt-1.5 text-[15px] leading-5 text-muted">{finding.plainEnglish}</p>
                    {finding.statuses.length > 0 && (
                      <p className="mt-1.5 text-[13px] leading-[18px] text-muted">
                        Code status: {finding.statuses.map((kind) => CODE_STATUS[kind].label).join(", ")}
                      </p>
                    )}
                  </div>
                  <dl className={`ios-rows ${hairlineTop}`}>
                    {finding.likelyFix && (
                      <div className="px-4 py-3">
                        <dt className="text-[13px] leading-[18px] text-muted">Likely fix</dt>
                        <dd className="mt-0.5 text-[17px] leading-[22px]">{finding.likelyFix}</dd>
                      </div>
                    )}
                    {finding.cost && (
                      <div className="px-4 py-3">
                        <dt className="text-[13px] leading-[18px] text-muted">Parts and labor</dt>
                        <dd className="mt-0.5">
                          <span className="font-rounded tnum text-title2">about {whole(finding.cost.expected)}</span>
                          <span className="tnum mt-0.5 block text-[15px] leading-5 text-muted">Range {range(finding.cost)}</span>
                        </dd>
                      </div>
                    )}
                    <div className="flex items-start gap-3 px-4 py-3">
                      <dt className="sr-only">How soon</dt>
                      <dd className="flex items-start gap-2.5 text-[15px] font-semibold leading-5">
                        <urgency.Icon size={20} aria-hidden className={`shrink-0 ${urgency.className}`} />
                        <span>
                          {finding.urgencyText}. {finding.driveableText}.
                        </span>
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <CodeStatusKey kinds={report.findings.flatMap((finding) => finding.statuses)} />

      {offer && (
        <Panel title="What this means for the value" flush>
          <div className="p-4">
            <p className="text-[15px] text-muted">Suggested offer</p>
            <p className="font-rounded tnum mt-0.5 text-title1">{whole(offer.suggested)}</p>
          </div>
          <dl className={`ios-rows ${hairlineTop}`}>
            <div className="flex min-h-[48px] items-baseline justify-between gap-4 px-4 py-3">
              <dt className="text-[17px]">Starting value</dt>
              <dd className="tnum text-[17px] text-muted">{whole(offer.base)}</dd>
            </div>
            <div className="flex min-h-[48px] items-baseline justify-between gap-4 px-4 py-3">
              <dt className="text-[17px]">Deduction</dt>
              <dd className="tnum text-[17px] text-muted">−{whole(offer.deduction)}</dd>
            </div>
          </dl>
          {offer.explanation.length > 0 && (
            <div className={hairlineTop}>
              <Lines items={offer.explanation} />
            </div>
          )}
        </Panel>
      )}

      {report.emissions && <EmissionsReadiness {...report.emissions} />}

      {unchecked.length > 0 && (
        <Panel title="What we couldn't check" flush>
          <ul className="ios-rows ios-rows-icons">
            {unchecked.map((item) => (
              <li key={item} className="flex items-start gap-3.5 px-4 py-3">
                <span aria-hidden className="flex h-[22px] w-[30px] shrink-0 items-center justify-center text-muted">
                  <CircleDashed size={20} />
                </span>
                <span className="min-w-0 flex-1 text-[17px] leading-[22px]">{item}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Recalls" aside={recalls.count || undefined} note={recalls.note} flush>
        <ul className="ios-rows">
          {recalls.count === 0 ? (
            <li className="flex min-h-[48px] items-center gap-3 px-4 py-3 text-[17px]">
              <ShieldCheck size={20} aria-hidden className="shrink-0 text-muted" />
              No recalls are listed in this report.
            </li>
          ) : (
            recalls.items.map((r) => (
              <li key={r.campaignNumber} className="px-4 py-3">
                <p className="text-headline">{r.component}</p>
                <p className="mt-0.5 text-[15px] leading-5 text-muted">{r.summary}</p>
                <p className="mt-1 font-mono-code text-[13px] text-muted">{r.campaignNumber}</p>
              </li>
            ))
          )}
          <li>
            <a
              className="flex min-h-[52px] items-center justify-between gap-3 px-4 py-3 text-[17px] text-accent transition-colors hover:bg-fill active:bg-surface-2"
              href={recalls.lookupUrl}
              target="_blank"
              rel="noreferrer"
            >
              Official recall lookup
              <SquareArrowOutUpRight size={18} aria-hidden className="shrink-0" />
            </a>
          </li>
        </ul>
      </Panel>

      {costs && (
        <details className="group overflow-hidden rounded-lg bg-surface">
          <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-fill">
            <span className="text-headline">Parts and costs</span>
            <span className="flex items-center gap-2 text-[17px] text-muted">
              <span className="tnum">about {whole(costs.totals.expected)}</span>
              <ChevronDown size={18} strokeWidth={2.5} aria-hidden className="shrink-0 text-faint transition-transform group-open:rotate-180 print:hidden" />
            </span>
          </summary>
          <p className={`${hairlineTop} tnum px-4 py-3 text-[15px] text-muted`}>
            Estimated range {range(costs.totals)} {report.currency}
          </p>
          <ul className={`ios-rows ${hairlineTop}`}>
            {costs.lines.map((line) => (
              <li key={line.label} className="flex min-h-[48px] items-baseline justify-between gap-3 px-4 py-3 text-[17px]">
                <span>{line.label}</span>
                <span className="tnum whitespace-nowrap text-muted">{whole(line.expected)}</span>
              </li>
            ))}
          </ul>
          {report.parts.length > 0 && (
            <ul className={`ios-rows ${hairlineTop}`}>
              {report.parts.map((part, i) => (
                <li key={i} className="flex items-start justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block text-[17px] leading-[22px]">
                      {[part.partType, part.position, part.qty > 1 && `× ${part.qty}`].filter(Boolean).join(" · ")}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-[18px] text-muted">
                      {[part.brand, part.partNumber, part.supplier].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="tnum whitespace-nowrap text-[15px] text-muted">
                    {part.unitPrice === null ? "No price" : `${formatPrice(part.unitPrice, report.currency)} each`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      <ReportActions />

      <footer className="space-y-2 px-4 text-[13px] leading-[18px] text-muted">
        {report.disclaimer.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p className="flex items-center justify-center gap-1.5 pt-4 text-center">
          <ShieldCheck size={14} aria-hidden className="shrink-0" />
          Scanned with {APP_NAME}: an old phone, given a second life.
        </p>
      </footer>
    </PageShell>
  );
}

export default async function ReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = buildReportData(token);
  return result.ok ? <Report report={result.report} /> : <Unavailable reason={result.reason} />;
}
