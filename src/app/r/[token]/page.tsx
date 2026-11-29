// PLAN.md §16.6 S8: the customer's report. Public, plain language, dark on screen and light on paper (tokens.css).
// Rendered on the server from buildReportData(), which holds no customer name, VIN, base value or dealer text.
// `?lang=fr` shows it in French (issue #53). Text the AI or the dealer wrote stays in English, marked as such.
import { Car, ChevronDown, CircleDashed, Eye, Info, Link2Off, OctagonAlert, ShieldCheck, SquareArrowOutUpRight, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CodeStatusKey } from "@/components/CodeStatusKey";
import { formatPrice, formatWholeMoney } from "@/components/format";
import { EmissionsReadiness } from "@/components/EmissionsReadiness";
import { ReadOnlyNote } from "@/components/ReadOnlyNote";
import { CodeChip, Notice, PageShell, Panel, SectionHeader, SeverityBadge } from "@/components/ui";
import { APP_NAME } from "@/lib/brand";
import { buildReportData, type ReportData, type ReportLang } from "@/lib/db/report";
import { errorEntry } from "@/lib/errors/catalog";
import { CODE_STATUS_COPY } from "@/lib/rules/codeStatus";
import { odometerText } from "@/lib/rules/format";
import { CODE_STATUS_FR, EMISSIONS_FR, odometerTextFr, plainForCodeFr } from "@/lib/rules/fr";
import { plainForCode } from "@/lib/rules/plain";
import { PrintButton, ReportActions } from "./ReportActions";
import { reportLang, STRINGS, type Strings } from "./strings";

export const dynamic = "force-dynamic";
// The address is the key to the report, so keep it out of search results.
export const metadata: Metadata = { title: "Your vehicle check", robots: { index: false, follow: false } };

// How soon to act, as an icon and words (never colour alone).
const URGENCY = {
  safety: { Icon: OctagonAlert, className: "text-bad" },
  soon: { Icon: TriangleAlert, className: "text-warn" },
  monitor: { Icon: Eye, className: "text-info" },
  cosmetic: { Icon: Info, className: "text-muted" },
} as const;


// A hairline across the top of a block inside a card, inset like iOS.
const hairlineTop = "relative before:absolute before:left-4 before:right-0 before:top-0 before:h-[0.5px] before:bg-separator";

function LangSwitch({ t }: { t: Strings }) {
  const { label, lang } = t.switchTo;
  return (
    <Link href={`?lang=${lang}`} hrefLang={lang} lang={lang} className="inline-flex min-h-11 items-center px-1 text-[17px] text-accent print:hidden">
      {label}
    </Link>
  );
}

/** In the French report, a piece of English text, marked for readers and screen readers. */
function English({ t, children }: { t: Strings; children: ReactNode }) {
  if (!t.inEnglish) return <>{children}</>;
  return (
    <>
      <span lang="en">{children}</span> <span className="text-[13px] text-muted">({t.inEnglish})</span>
    </>
  );
}

function Unavailable({ reason, lang }: { reason: "not_found" | "expired" | "revoked"; lang: ReportLang }) {
  const t = STRINGS[lang];
  const message = lang === "en" && reason !== "not_found" ? errorEntry(reason).message : { not_found: t.notFound, expired: t.expired, revoked: t.revoked }[reason];
  const action = {
    not_found: t.notFoundAction,
    expired: null,
    revoked: lang === "en" ? errorEntry("revoked").action : t.newLink,
  }[reason];
  return (
    <PageShell title={t.unavailable} subtitle={APP_NAME}>
      <div lang={lang} className="flex flex-col items-center rounded-lg bg-surface px-6 py-10 text-center">
        <Link2Off size={44} strokeWidth={1.75} aria-hidden className="text-muted" />
        <p className="mt-4 text-title3">{message}</p>
        {action && <p className="mt-2 max-w-sm text-[15px] leading-5 text-muted">{action}</p>}
        <LangSwitch t={t} />
      </div>
    </PageShell>
  );
}

/** A plain list of sentences as inset rows. */
function Lines({ items, t }: { items: string[]; t: Strings }) {
  return (
    <ul className="ios-rows">
      {items.map((item) => (
        <li key={item} className="px-4 py-3 text-[17px] leading-[22px]">
          <English t={t}>{item}</English>
        </li>
      ))}
    </ul>
  );
}

function Report({ report }: { report: ReportData }) {
  const { vehicle, costs, offer, recalls, couldntCheck } = report;
  const t = STRINGS[report.lang];
  const fr = report.lang === "fr";
  const statusCopy = fr ? CODE_STATUS_FR : CODE_STATUS_COPY;
  const date = (iso: string) => new Date(iso).toLocaleDateString(t.locale, { year: "numeric", month: "long", day: "numeric" });
  const odometer = fr ? odometerTextFr : odometerText;
  const codeTitle = (code: string) => (fr ? plainForCodeFr(code) : plainForCode(code)).title;
  const whole = (amount: number) => formatWholeMoney(amount, report.currency, t.locale);
  const range = (r: { low: number; high: number }) => `${whole(r.low)} – ${whole(r.high)}`;
  const summary = [
    report.headline && { key: "headline", text: report.headline, english: Boolean(report.headlineInEnglish) },
    report.summary && { key: "summary", text: report.summary, english: true },
  ].filter((line): line is { key: string; text: string; english: boolean } => Boolean(line));
  const unchecked = [
    ...(couldntCheck.unfinishedSelfTests.length > 0 ? [t.unfinished(couldntCheck.unfinishedSelfTests.join(", "))] : []),
    ...couldntCheck.notes,
  ];

  return (
    <PageShell title={t.title} subtitle={`${t.reportName} · ${date(report.scannedAt ?? report.generatedAt)}`} footer={<PrintButton label={t.print} />}>
      <section lang={report.lang} aria-label={fr ? "Véhicule" : "Vehicle"} className="space-y-3">
        <LangSwitch t={t} />
        <div className="flex items-center gap-4 rounded-lg bg-surface p-4">
          <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] bg-surface-2 text-fg">
            <Car size={28} strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="text-title3">
              {vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim() : t.vehicleUnknown}
            </p>
            <p className="tnum mt-0.5 text-[15px] leading-5 text-muted">
              {t.odometer}
              {t.colon}
              {odometer(report.odometerKm, report.units)}
            </p>
          </div>
        </div>
        {report.demoData && <Notice tone="warn">{t.demo}</Notice>}
        {t.englishNote && <Notice tone="info">{t.englishNote}</Notice>}
        {report.notice && (
          <Notice tone="info">
            <English t={t}>{report.notice}</English>
          </Notice>
        )}
        <ReadOnlyNote text={t.readOnlyScan} />
      </section>

      {(summary.length > 0 || report.confidence) && (
        <Panel title={t.summary} flush>
          {summary.length > 0 && (
            <div className="space-y-3 p-4 text-[17px] leading-[24px]">
              {summary.map((line) => (
                <p key={line.key}>{line.english ? <English t={t}>{line.text}</English> : line.text}</p>
              ))}
            </div>
          )}
          {report.confidence && (
            <dl className={summary.length > 0 ? hairlineTop : ""}>
              <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-3">
                <dt className="text-[17px]">{t.confidence}</dt>
                <dd className="text-[17px] text-muted">{report.confidence.label}</dd>
              </div>
            </dl>
          )}
        </Panel>
      )}

      {report.redFlags.length > 0 && (
        <Panel title={t.worthKnowing} aside={report.redFlags.length} flush>
          <ul className="ios-rows">
            {report.redFlags.map((flag) => (
              <li key={flag.id} className="px-4 py-3.5">
                <SeverityBadge severity={flag.severity} label={t.severity[flag.severity]} />
                <p className="mt-2 text-[17px] leading-[22px]">{flag.inEnglish ? <English t={t}>{flag.text}</English> : flag.text}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <section>
        <SectionHeader title={t.whatWeFound} aside={report.findings.length || undefined} />
        {report.findings.length === 0 ? (
          <p className="rounded-lg bg-surface p-4 text-[17px] text-muted">{t.noFindings}</p>
        ) : (
          <ul className="space-y-3">
            {report.findings.map((finding) => {
              const urgency = URGENCY[finding.urgency];
              return (
                <li key={finding.code} className="overflow-hidden rounded-lg bg-surface">
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-headline first-letter:uppercase">{codeTitle(finding.code)}</h3>
                      <span className="sr-only">{t.code}</span>
                      <CodeChip code={finding.code} />
                    </div>
                    <p className="mt-1.5 text-[15px] leading-5 text-muted">
                      <English t={t}>{finding.plainEnglish}</English>
                    </p>
                    {finding.statuses.length > 0 && (
                      <p className="mt-1.5 text-[13px] leading-[18px] text-muted">
                        {t.codeStatus}
                        {t.colon}
                        {finding.statuses.map((kind) => statusCopy.statuses[kind].label).join(", ")}
                      </p>
                    )}
                  </div>
                  <dl className={`ios-rows ${hairlineTop}`}>
                    {finding.likelyFix && (
                      <div className="px-4 py-3">
                        <dt className="text-[13px] leading-[18px] text-muted">{t.likelyFix}</dt>
                        <dd className="mt-0.5 text-[17px] leading-[22px]">
                          <English t={t}>{finding.likelyFix}</English>
                        </dd>
                      </div>
                    )}
                    {finding.cost && (
                      <div className="px-4 py-3">
                        <dt className="text-[13px] leading-[18px] text-muted">{t.partsLabor}</dt>
                        <dd className="mt-0.5">
                          <span className="font-rounded tnum text-title2">
                            {t.about} {whole(finding.cost.expected)}
                          </span>
                          <span className="tnum mt-0.5 block text-[15px] leading-5 text-muted">
                            {t.range} {range(finding.cost)}
                          </span>
                        </dd>
                      </div>
                    )}
                    <div className="flex items-start gap-3 px-4 py-3">
                      <dt className="sr-only">{t.howSoon}</dt>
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

      <CodeStatusKey kinds={report.findings.flatMap((finding) => finding.statuses)} copy={statusCopy} />

      {offer && (
        <Panel title={t.value} flush>
          <div className="p-4">
            <p className="text-[15px] text-muted">{t.suggested}</p>
            <p className="font-rounded tnum mt-0.5 text-title1">{whole(offer.suggested)}</p>
          </div>
          <dl className={`ios-rows ${hairlineTop}`}>
            <div className="flex min-h-[48px] items-baseline justify-between gap-4 px-4 py-3">
              <dt className="text-[17px]">{t.base}</dt>
              <dd className="tnum text-[17px] text-muted">{whole(offer.base)}</dd>
            </div>
            <div className="flex min-h-[48px] items-baseline justify-between gap-4 px-4 py-3">
              <dt className="text-[17px]">{t.deduction}</dt>
              <dd className="tnum text-[17px] text-muted">−{whole(offer.deduction)}</dd>
            </div>
          </dl>
          {offer.explanation.length > 0 && (
            <div className={hairlineTop}>
              <Lines items={offer.explanation} t={t} />
            </div>
          )}
        </Panel>
      )}

      {report.emissions && <EmissionsReadiness {...report.emissions} {...(fr ? EMISSIONS_FR : {})} />}

      {unchecked.length > 0 && (
        <Panel title={t.couldntCheck} flush>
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

      <Panel title={t.recalls} aside={recalls.count || undefined} note={recalls.note} flush>
        <ul className="ios-rows">
          {recalls.count === 0 ? (
            <li className="flex min-h-[48px] items-center gap-3 px-4 py-3 text-[17px]">
              <ShieldCheck size={20} aria-hidden className="shrink-0 text-muted" />
              {t.noRecalls}
            </li>
          ) : (
            recalls.items.map((r) => (
              <li key={r.campaignNumber} className="px-4 py-3">
                <p className="text-headline">
                  <English t={t}>{r.component}</English>
                </p>
                <p className="mt-0.5 text-[15px] leading-5 text-muted" lang={fr ? "en" : undefined}>
                  {r.summary}
                </p>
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
              {t.recallLookup}
              <SquareArrowOutUpRight size={18} aria-hidden className="shrink-0" />
            </a>
          </li>
        </ul>
      </Panel>

      {costs && (
        <details className="group overflow-hidden rounded-lg bg-surface">
          <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-fill">
            <span className="text-headline">{t.partsAndCosts}</span>
            <span className="flex items-center gap-2 text-[17px] text-muted">
              <span className="tnum">
                {t.about} {whole(costs.totals.expected)}
              </span>
              <ChevronDown size={18} strokeWidth={2.5} aria-hidden className="shrink-0 text-faint transition-transform group-open:rotate-180 print:hidden" />
            </span>
          </summary>
          <p className={`${hairlineTop} tnum px-4 py-3 text-[15px] text-muted`}>
            {t.estimatedRange} {range(costs.totals)} {report.currency}
          </p>
          <ul className={`ios-rows ${hairlineTop}`}>
            {costs.lines.map((line) => (
              <li key={line.label} className="flex min-h-[48px] items-baseline justify-between gap-3 px-4 py-3 text-[17px]">
                <span>
                  <English t={t}>{line.label}</English>
                </span>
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
                      <English t={t}>{[part.partType, part.position, part.qty > 1 && `× ${part.qty}`].filter(Boolean).join(" · ")}</English>
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-[18px] text-muted">
                      {[part.brand, part.partNumber, part.supplier].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="tnum whitespace-nowrap text-[15px] text-muted">
                    {part.unitPrice === null ? t.noPrice : `${formatPrice(part.unitPrice, report.currency, t.locale)} ${t.each}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      <ReportActions sectionLabel={t.openElsewhere} hint={t.scanHint} qrLabel={t.qrLabel} />

      <footer className="space-y-2 px-4 text-[13px] leading-[18px] text-muted">
        {report.disclaimer.slice(0, -1).map((line) => (
          <p key={line}>
            <English t={t}>{line}</English>
          </p>
        ))}
        <p>{report.disclaimer.at(-1)}</p>
        <p className="flex items-center justify-center gap-1.5 pt-4 text-center">
          <ShieldCheck size={14} aria-hidden className="shrink-0" />
          {t.footer}
        </p>
      </footer>
    </PageShell>
  );
}

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams?: Promise<{ lang?: string | string[] }>;
}) {
  const { token } = await params;
  const lang = reportLang((await searchParams)?.lang);
  const result = buildReportData(token, undefined, undefined, lang);
  return result.ok ? <Report report={result.report} /> : <Unavailable reason={result.reason} lang={lang} />;
}
