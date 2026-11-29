// PLAN.md §16.6 S8: the customer's report. Public, light theme, plain language. Rendered on the server
// from buildReportData(), which holds no customer name, VIN, base value or dealer text.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { formatPrice, formatWholeMoney } from "@/components/format";
import { PageShell, Panel, SeverityBadge } from "@/components/ui";
import { buildReportData, type ReportData } from "@/lib/db/report";
import { errorEntry } from "@/lib/errors/catalog";
import { odometerText } from "@/lib/rules/format";
import { plainForCode } from "@/lib/rules/plain";
import { ReportActions } from "./ReportActions";

export const dynamic = "force-dynamic";
// The address is the key to the report, so keep it out of search results.
export const metadata: Metadata = { title: "Your vehicle check", robots: { index: false, follow: false } };

const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

function Unavailable({ reason }: { reason: "not_found" | "expired" | "revoked" }) {
  const message = reason === "not_found" ? "This report link doesn't exist." : errorEntry(reason).message;
  const action = {
    not_found: "Check the link, or ask the dealer for a new one.",
    expired: null,
    revoked: errorEntry("revoked").action,
  }[reason];
  return (
    <PageShell eyebrow="TRADE-IN TRUTH" title="Report unavailable" light>
      <p className="text-lg font-semibold">{message}</p>
      {action && <p className="text-[var(--text-muted)]">{action}</p>}
    </PageShell>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-2 pl-5 text-sm leading-6">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

function Report({ report }: { report: ReportData }) {
  const { vehicle, costs, offer, recalls, couldntCheck } = report;
  const whole = (amount: number) => formatWholeMoney(amount, report.currency);
  const range = (r: { low: number; high: number }) => `${whole(r.low)} – ${whole(r.high)}`;
  const summary = [
    report.headline,
    report.summary,
    report.confidence && `Trade-in confidence: ${report.confidence.label}`,
  ].filter(Boolean);

  return (
    <PageShell eyebrow="TRADE-IN TRUTH" title={`Your vehicle check · ${date(report.scannedAt ?? report.generatedAt)}`} light>
      <div>
        <p className="text-xl font-semibold">
          {vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() : "Vehicle not identified"}
        </p>
        <p className="text-sm text-[var(--text-muted)]">Odometer: {odometerText(report.odometerKm, report.units)}</p>
      </div>

      {report.demoData && (
        <p className="border border-[var(--warn)] p-3 text-sm font-semibold">
          This report includes demo data. It may not describe a real vehicle or real prices.
        </p>
      )}
      {report.notice && <p className="text-sm text-[var(--text-muted)]">{report.notice}</p>}

      {summary.length > 0 && (
        <Panel title="Summary">
          <Bullets items={summary} />
        </Panel>
      )}

      {report.redFlags.length > 0 && (
        <Panel title="Worth knowing">
          <ul className="space-y-4">
            {report.redFlags.map((flag) => (
              <li key={flag.id}>
                <SeverityBadge severity={flag.severity} />
                <p className="mt-1 text-sm leading-6">{flag.text}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <section>
        <h2 className="font-display mb-3 text-xl font-bold">What we found</h2>
        {report.findings.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No repair details are listed in this report.</p>
        ) : (
          <ul className="space-y-3">
            {report.findings.map((finding) => (
              <li key={finding.code} className="border border-[var(--border)] bg-[var(--surface)] p-4 text-sm leading-6">
                <h3 className="text-lg font-semibold first-letter:uppercase">{plainForCode(finding.code).title}</h3>
                <p className="font-mono-code text-xs text-[var(--text-muted)]">Code {finding.code}</p>
                <p className="mt-2">{finding.plainEnglish}</p>
                {finding.likelyFix && <p className="mt-2">Likely fix: {finding.likelyFix}</p>}
                {finding.cost && (
                  <p>
                    Parts and labor: about {whole(finding.cost.expected)} (range {range(finding.cost)})
                  </p>
                )}
                <p className="mt-2 font-semibold">
                  {finding.urgencyText}. {finding.driveableText}.
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {offer && (
        <Panel title="What this means for the value">
          <p className="text-sm leading-6">
            Starting value {whole(offer.base)}, less {whole(offer.deduction)}, gives a suggested offer of{" "}
            <strong>{whole(offer.suggested)}</strong>.
          </p>
          <div className="mt-3">
            <Bullets items={offer.explanation} />
          </div>
        </Panel>
      )}

      <Panel title="What we couldn't check">
        <Bullets
          items={[
            ...(couldntCheck.unfinishedSelfTests.length > 0
              ? [`These self-tests had not finished: ${couldntCheck.unfinishedSelfTests.join(", ")}.`]
              : []),
            ...couldntCheck.notes,
          ]}
        />
      </Panel>

      <Panel title="Recalls">
        {recalls.count === 0 ? (
          <p className="text-sm">No recalls are listed in this report.</p>
        ) : (
          <Bullets items={recalls.items.map((r) => `${r.component}: ${r.summary} (${r.campaignNumber})`)} />
        )}
        <p className="mt-3 text-sm text-[var(--text-muted)]">{recalls.note}</p>
        <a className="inline-flex min-h-11 items-center text-sm underline" href={recalls.lookupUrl} target="_blank" rel="noreferrer">
          Official recall lookup
        </a>
      </Panel>

      {costs && (
        <details className="border border-[var(--border)] bg-[var(--surface)] px-4">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 font-semibold">
            <span>Parts and costs</span>
            <span className="font-mono-code text-sm">about {whole(costs.totals.expected)}</span>
          </summary>
          <p className="text-sm">
            Estimated range {range(costs.totals)} {report.currency}
          </p>
          <ul className="my-3 text-sm">
            {costs.lines.map((line) => (
              <li key={line.label} className="flex justify-between gap-3 border-t border-[var(--border)] py-2">
                <span>{line.label}</span>
                <span className="whitespace-nowrap font-mono-code">{whole(line.expected)}</span>
              </li>
            ))}
          </ul>
          {report.parts.length > 0 && (
            <ul className="mb-4 text-sm">
              {report.parts.map((part, i) => (
                <li key={i} className="flex justify-between gap-3 border-t border-[var(--border)] py-2">
                  <span>
                    {[part.partType, part.position, part.qty > 1 && `× ${part.qty}`].filter(Boolean).join(" · ")}
                    <span className="block text-xs text-[var(--text-muted)]">
                      {[part.brand, part.partNumber, part.supplier].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="whitespace-nowrap font-mono-code">
                    {part.unitPrice === null ? "No price" : `${formatPrice(part.unitPrice, report.currency)} each`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      <ReportActions />

      <footer className="space-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
        {report.disclaimer.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p>Scanned with Trade-in Truth: an old phone, given a second life.</p>
      </footer>
    </PageShell>
  );
}

export default async function ReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = buildReportData(token);
  return result.ok ? <Report report={result.report} /> : <Unavailable reason={result.reason} />;
}
