// PLAN.md §16.6 S8: the customer's report. Public, light theme, plain language. Rendered on the server
// from buildReportData(), which holds no customer name, VIN, base value or dealer text.
// `?lang=fr` shows it in French (issue #53). Text the AI or the dealer wrote stays in English, marked as such.
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatPrice, formatWholeMoney } from "@/components/format";
import { PageShell, Panel, SeverityBadge } from "@/components/ui";
import { buildReportData, type ReportData, type ReportLang } from "@/lib/db/report";
import { odometerTextFr, plainForCodeFr } from "@/lib/rules/fr";
import { odometerText } from "@/lib/rules/format";
import { plainForCode } from "@/lib/rules/plain";
import { ReportActions } from "./ReportActions";
import { reportLang, STRINGS, type Strings } from "./strings";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string }>; searchParams?: Promise<{ lang?: string | string[] }> };

// The address is the key to the report, so keep it out of search results.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const lang = reportLang((await searchParams)?.lang);
  return { title: STRINGS[lang].title, robots: { index: false, follow: false } };
}

function LangSwitch({ t }: { t: Strings }) {
  const { label, lang } = t.switchTo;
  return (
    <Link href={`?lang=${lang}`} hrefLang={lang} lang={lang} className="inline-flex min-h-11 items-center text-sm underline print:hidden">
      {label}
    </Link>
  );
}

/** In the French report, a piece of English text, marked for readers and screen readers. */
function English({ t, children }: { t: Strings; children: ReactNode }) {
  if (!t.inEnglish) return <>{children}</>;
  return (
    <>
      <span lang="en">{children}</span> <span className="text-xs text-[var(--text-muted)]">({t.inEnglish})</span>
    </>
  );
}

function Unavailable({ reason, lang }: { reason: "not_found" | "expired" | "revoked"; lang: ReportLang }) {
  const t = STRINGS[lang];
  const message = { not_found: t.notFound, expired: t.expired, revoked: t.revoked }[reason];
  const action = { not_found: t.notFoundAction, expired: null, revoked: t.newLink }[reason];
  return (
    <PageShell eyebrow="TRADE-IN TRUTH" title={t.unavailable} light>
      <div lang={lang} className="space-y-2">
        <p className="text-lg font-semibold">{message}</p>
        {action && <p className="text-[var(--text-muted)]">{action}</p>}
        <LangSwitch t={t} />
      </div>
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
  const t = STRINGS[report.lang];
  const fr = report.lang === "fr";
  const { vehicle, costs, offer, recalls, couldntCheck } = report;
  const whole = (amount: number) => formatWholeMoney(amount, report.currency, t.locale);
  const range = (r: { low: number; high: number }) => `${whole(r.low)} – ${whole(r.high)}`;
  const date = (iso: string) => new Date(iso).toLocaleDateString(t.locale, { year: "numeric", month: "long", day: "numeric" });
  const odometer = fr ? odometerTextFr : odometerText;
  const codeTitle = (code: string) => (fr ? plainForCodeFr(code) : plainForCode(code)).title;
  const summary: ReactNode[] = [
    report.headline && (report.headlineInEnglish ? <English t={t}>{report.headline}</English> : report.headline),
    report.summary && <English t={t}>{report.summary}</English>,
    report.confidence && `${t.confidence}${t.colon}${report.confidence.label}`,
  ].filter(Boolean);
  const aiDisclaimer = report.disclaimer.slice(0, -1);
  const fixedDisclaimer = report.disclaimer.at(-1);

  return (
    <PageShell eyebrow="TRADE-IN TRUTH" title={`${t.title} · ${date(report.scannedAt ?? report.generatedAt)}`} light>
      <div lang={report.lang} className="space-y-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xl font-semibold">
              {vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() : t.vehicleUnknown}
            </p>
            <p className="text-sm text-[var(--text-muted)]">
              {t.odometer}{t.colon}{odometer(report.odometerKm, report.units)}
            </p>
          </div>
          <LangSwitch t={t} />
        </div>

        {report.demoData && <p className="border border-[var(--warn)] p-3 text-sm font-semibold">{t.demo}</p>}
        {t.englishNote && <p className="text-sm text-[var(--text-muted)]">{t.englishNote}</p>}
        {report.notice && (
          <p className="text-sm text-[var(--text-muted)]">
            <English t={t}>{report.notice}</English>
          </p>
        )}

        {summary.length > 0 && (
          <Panel title={t.summary}>
            <Bullets items={summary} />
          </Panel>
        )}

        {report.redFlags.length > 0 && (
          <Panel title={t.worthKnowing}>
            <ul className="space-y-4">
              {report.redFlags.map((flag) => (
                <li key={flag.id}>
                  <SeverityBadge severity={flag.severity} label={t.severity[flag.severity]} />
                  <p className="mt-1 text-sm leading-6">{flag.inEnglish ? <English t={t}>{flag.text}</English> : flag.text}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <section>
          <h2 className="font-display mb-3 text-xl font-bold">{t.whatWeFound}</h2>
          {report.findings.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">{t.noFindings}</p>
          ) : (
            <ul className="space-y-3">
              {report.findings.map((finding) => (
                <li key={finding.code} className="border border-[var(--border)] bg-[var(--surface)] p-4 text-sm leading-6">
                  <h3 className="text-lg font-semibold first-letter:uppercase">{codeTitle(finding.code)}</h3>
                  <p className="font-mono-code text-xs text-[var(--text-muted)]">
                    {t.code} {finding.code}
                  </p>
                  <p className="mt-2">
                    <English t={t}>{finding.plainEnglish}</English>
                  </p>
                  {finding.likelyFix && (
                    <p className="mt-2">
                      {t.likelyFix}{t.colon}<English t={t}>{finding.likelyFix}</English>
                    </p>
                  )}
                  {finding.cost && <p>{t.partsAndLabor(whole(finding.cost.expected), range(finding.cost))}</p>}
                  <p className="mt-2 font-semibold">
                    {finding.urgencyText}. {finding.driveableText}.
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {offer && (
          <Panel title={t.value}>
            <p className="text-sm leading-6">
              {t.offer(whole(offer.base), whole(offer.deduction))} <strong>{whole(offer.suggested)}</strong>.
            </p>
            <div className="mt-3">
              <Bullets items={offer.explanation.map((line) => <English key={line} t={t}>{line}</English>)} />
            </div>
          </Panel>
        )}

        <Panel title={t.couldntCheck}>
          <Bullets
            items={[
              ...(couldntCheck.unfinishedSelfTests.length > 0 ? [t.unfinished(couldntCheck.unfinishedSelfTests.join(", "))] : []),
              ...couldntCheck.notes,
            ]}
          />
        </Panel>

        <Panel title={t.recalls}>
          {recalls.count === 0 ? (
            <p className="text-sm">{t.noRecalls}</p>
          ) : (
            <Bullets items={recalls.items.map((r) => <English key={r.campaignNumber} t={t}>{`${r.component}: ${r.summary} (${r.campaignNumber})`}</English>)} />
          )}
          <p className="mt-3 text-sm text-[var(--text-muted)]">{recalls.note}</p>
          <a className="inline-flex min-h-11 items-center text-sm underline" href={recalls.lookupUrl} target="_blank" rel="noreferrer">
            {t.recallLookup}
          </a>
        </Panel>

        {costs && (
          <details className="border border-[var(--border)] bg-[var(--surface)] px-4">
            <summary className="flex min-h-12 cursor-pointer items-center justify-between gap-3 font-semibold">
              <span>{t.partsAndCosts}</span>
              <span className="font-mono-code text-sm">
                {t.about} {whole(costs.totals.expected)}
              </span>
            </summary>
            <p className="text-sm">
              {t.estimatedRange} {range(costs.totals)} {report.currency}
            </p>
            <ul className="my-3 text-sm">
              {costs.lines.map((line) => (
                <li key={line.label} className="flex justify-between gap-3 border-t border-[var(--border)] py-2">
                  <span>
                    <English t={t}>{line.label}</English>
                  </span>
                  <span className="whitespace-nowrap font-mono-code">{whole(line.expected)}</span>
                </li>
              ))}
            </ul>
            {report.parts.length > 0 && (
              <ul className="mb-4 text-sm">
                {report.parts.map((part, i) => (
                  <li key={i} className="flex justify-between gap-3 border-t border-[var(--border)] py-2">
                    <span>
                      <English t={t}>{[part.partType, part.position, part.qty > 1 && `× ${part.qty}`].filter(Boolean).join(" · ")}</English>
                      <span className="block text-xs text-[var(--text-muted)]">
                        {[part.brand, part.partNumber, part.supplier].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="whitespace-nowrap font-mono-code">
                      {part.unitPrice === null ? t.noPrice : `${formatPrice(part.unitPrice, report.currency, t.locale)} ${t.each}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}

        <ReportActions printLabel={t.print} qrLabel={t.qrLabel} />

        <footer className="space-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--text-muted)]">
          {aiDisclaimer.map((line) => (
            <p key={line}>
              <English t={t}>{line}</English>
            </p>
          ))}
          {fixedDisclaimer && <p>{fixedDisclaimer}</p>}
          <p>{t.footer}</p>
        </footer>
      </div>
    </PageShell>
  );
}

export default async function ReportPage({ params, searchParams }: Props) {
  const { token } = await params;
  const lang = reportLang((await searchParams)?.lang);
  const result = buildReportData(token, undefined, undefined, lang);
  return result.ok ? <Report report={result.report} /> : <Unavailable reason={result.reason} lang={lang} />;
}
