// Customer report data for /r/[token] (PLAN.md §16.6 S8). Built field by field from customer-safe
// data only: no customer name, VIN, base value, dealer text or raw log. Offer math is included only
// when the dealer shared it (show_offer).
import "server-only";
import type { Urgency } from "../ai/schemas";
import { config } from "../config";
import { causeKey } from "../estimate/estimate";
import { formatMoney } from "../money";
import { RECALL_LOOKUP_URL } from "../enrich/recalls";
import { reportedStatuses } from "../rules/codeStatus";
import { confidenceForScan } from "../rules/confidence";
import { COPY } from "../rules/copy";
import { emissionsReadiness, type EmissionsVerdict } from "../rules/emissions";
import { CONFIDENCE_LABEL_FR, COPY_FR, customerFlagTextFr, customerHeadlineFr, emissionsFr, MONITOR_PLAIN_FR } from "../rules/fr";
import { MONITOR_PLAIN } from "../rules/plain";
import { scanHeadline } from "../rules/redflags";
import { codesUnread } from "../rules/unread";
import type { DtcKind, MonitorName } from "../scan/types";
import { getAppraisal } from "./appraisals";
import { getDb, type Db } from "./client";
import { checkShareToken } from "./share";

const URGENCY_TEXT: Record<Urgency, string> = {
  safety: "Get this fixed before driving much more",
  soon: "Get this fixed soon",
  monitor: "Keep an eye on it",
  cosmetic: "Not urgent",
};

const DRIVEABLE_TEXT = { yes: "OK to drive", "yes-with-caution": "Drive with care", no: "Don't drive until it's fixed" } as const;

// The customer report in French (issue #53). Text written by the AI or the dealer stays in English and the
// page labels it; red flags and the headline are translated only when they match the stored English.
export type ReportLang = "en" | "fr";

const TEXT = {
  en: {
    urgency: URGENCY_TEXT,
    driveable: DRIVEABLE_TEXT,
    readOnly: "This is a read-only computer scan, not a full mechanical inspection.",
    unfinished: "We couldn't finish every check during the scan.",
    codesUnread: COPY.codesUnread,
    noMileage: "This car doesn't report its mileage to the scanner. That's normal for many models.",
    engineOff: "The engine was off, so live data and charging checks were skipped.",
    recallNote:
      "Recalls are listed for this model and year, not this exact car, so they may already have been fixed. Check with the VIN on the official lookup.",
    symptoms: "Codes are symptoms. A technician should confirm the cause before ordering parts.",
    repairChoice: (low: string, high: string, deduction: string) =>
      `A shop would likely charge between ${low} and ${high} for these repairs. The offer is reduced by ${deduction} for them. You can have them done first or leave them in the offer. A repair doesn't guarantee a different offer, so ask the dealer before deciding.`,
  },
  fr: {
    urgency: {
      safety: "Faites réparer ceci avant de rouler beaucoup plus",
      soon: "Faites réparer ceci bientôt",
      monitor: "Gardez un œil là-dessus",
      cosmetic: "Pas urgent",
    } satisfies Record<Urgency, string>,
    driveable: { yes: "Peut rouler", "yes-with-caution": "Roulez avec prudence", no: "Ne roulez pas avant la réparation" },
    readOnly: "Il s'agit d'une lecture de l'ordinateur de la voiture, pas d'une inspection mécanique complète.",
    unfinished: "Nous n'avons pas pu terminer toutes les vérifications pendant la lecture.",
    codesUnread: COPY_FR.codesUnread,
    noMileage: "Cette voiture ne transmet pas son kilométrage à l'outil de lecture. C'est normal pour bien des modèles.",
    engineOff: "Le moteur était arrêté, alors les données en direct et les vérifications de charge ont été omises.",
    recallNote:
      "Les rappels sont indiqués pour ce modèle et cette année, pas pour cette voiture précise, alors ils ont peut-être déjà été effectués. Vérifiez avec le NIV dans l'outil de recherche officiel.",
    symptoms: "Les codes sont des symptômes. Un technicien devrait confirmer la cause avant de commander des pièces.",
    repairChoice: (low: string, high: string, deduction: string) =>
      `Un atelier demanderait probablement entre ${low} et ${high} pour ces réparations. L'offre est réduite de ${deduction} pour celles-ci. Vous pouvez les faire faire d'abord ou les laisser dans l'offre. Une réparation ne garantit pas une offre différente, alors parlez-en au concessionnaire avant de décider.`,
  },
} as const;

export type Range = { low: number; expected: number; high: number };

export type ReportData = {
  lang: ReportLang;
  generatedAt: string;
  scannedAt: string | null;
  units: "imperial" | "metric";
  currency: string;
  vehicle: { year: number; make: string; model: string; trim?: string } | null;
  odometerKm: number;
  summary: string | null;
  // Customer-facing one-liner from the rules engine (§16.7) and the confidence level, without the dealer "why".
  headline: string | null;
  // In a French report: true when the headline couldn't be translated and is shown in English.
  headlineInEnglish?: boolean;
  confidence: { level: "high" | "medium" | "low"; label: string } | null;
  // inEnglish: in a French report, a flag whose text couldn't be translated and is shown in English.
  redFlags: Array<{ id: string; severity: "high" | "medium" | "info"; text: string; inEnglish?: boolean }>;
  findings: Array<{
    code: string;
    title: string;
    // How the car's computer reported this code. Empty when the scan has no status for it.
    statuses: DtcKind[];
    plainEnglish: string;
    likelyFix: string | null;
    urgency: Urgency;
    urgencyText: string;
    driveableText: string;
    cost: Range | null;
  }>;
  // Would it pass the OBD part of an emissions test today (issue #120)? Null without a scan.
  emissions: { verdict: EmissionsVerdict; title: string; detail: string } | null;
  couldntCheck: { unfinishedSelfTests: string[]; notes: string[] };
  recalls: { count: number; items: Array<{ campaignNumber: string; component: string; summary: string }>; lookupUrl: string; note: string };
  costs: { totals: Range; lines: Array<{ label: string; low: number; expected: number; high: number; note?: string }> } | null;
  parts: Array<{ partType: string; position?: string; qty: number; brand?: string; partNumber?: string; unitPrice: number | null; supplier: string }>;
  // Only when the dealer chose "Share offer math with customer".
  offer?: {
    base: number;
    suggested: number;
    deduction: number;
    explanation: string[];
    // "Fix it yourself or take the deduction" (issue #51): the shop repair range shown next to the deduction,
    // with a neutral note that promises no particular value.
    repairChoice: { low: number; high: number; deduction: number; note: string };
  };
  demoData: boolean;
  notice: string | null;
  disclaimer: string[];
};

const pickEmissions = ({ verdict, title, detail }: ReturnType<typeof emissionsReadiness>) => ({ verdict, title, detail });

export type ReportResult = { ok: true; report: ReportData } | { ok: false; reason: "not_found" | "expired" | "revoked" };

export function buildReportData(token: string, now: Date = new Date(), db: Db = getDb(), lang: ReportLang = "en"): ReportResult {
  const check = checkShareToken(token, now, db);
  if (!check.ok) return check;
  const a = getAppraisal(check.share.appraisalId, db);
  if (!a) return { ok: false, reason: "not_found" };

  const scan = a.scan;
  const diagnosis = a.diagnosis?.diagnosis ?? null;
  const estimate = a.estimate;
  const confidence = scan ? confidenceForScan(scan, a.redFlags ?? []) : null;
  const text = TEXT[lang];
  const fr = lang === "fr";

  const findings: ReportData["findings"] = (diagnosis?.findings ?? []).map((f) => {
    const lines = (estimate?.lines ?? []).filter((l) => l.findingCode === f.code);
    const cost = lines.length
      ? lines.reduce((r, l) => ({ low: r.low + l.low, expected: r.expected + l.expected, high: r.high + l.high }), { low: 0, expected: 0, high: 0 })
      : null;
    // The same causes the estimate priced: the dealer's picks, else the top one.
    const picked = f.causes.filter((c) => a.selection?.selectedCauses.includes(causeKey(f.code, c.id)));
    const fixes = (picked.length ? picked : f.causes.slice(0, 1)).map((c) => c.repair);
    return {
      code: f.code,
      title: f.title,
      statuses: reportedStatuses((scan?.dtcs ?? []).filter((d) => d.code === f.code).map((d) => d.kind)),
      plainEnglish: f.plainEnglish,
      likelyFix: fixes.join("; ") || null,
      urgency: f.urgency,
      urgencyText: text.urgency[f.urgency],
      driveableText: text.driveable[f.driveable],
      cost,
    };
  });

  const unfinishedSelfTests = Object.entries(scan?.monitors ?? {})
    .filter(([, m]) => m?.state === "incomplete")
    .map(([name]) => (fr ? MONITOR_PLAIN_FR : MONITOR_PLAIN)[name as MonitorName]?.label ?? name);
  const notes: string[] = [text.readOnly];
  if (scan && !scan.complete) notes.push(text.unfinished);
  if (scan && codesUnread(scan)) notes.push(text.codesUnread);
  if (scan && scan.odometer.pidKm === null) notes.push(text.noMileage);
  if (scan && scan.engineRunning === false) notes.push(text.engineOff);

  const flags = a.redFlags ?? [];
  const headlineEn = scan ? scanHeadline(scan, flags, config.UNITS).customer : null;
  const headlineFr = fr && scan && headlineEn ? customerHeadlineFr(headlineEn, scan, flags, config.UNITS) : null;
  const readiness = scan ? emissionsReadiness(scan, a.vehicle?.year ?? null) : null;
  const emissions =
    scan && readiness
      ? { ...pickEmissions(readiness), ...(fr ? emissionsFr(readiness, scan.mil.on, a.vehicle?.year ?? null) : {}) }
      : null;

  const parts = (a.order?.groups ?? []).flatMap((g) =>
    g.lines.map((l) => ({
      partType: l.partType,
      position: l.position,
      qty: l.qty,
      brand: l.brand,
      partNumber: l.partNumber,
      unitPrice: l.unitPrice,
      supplier: l.supplier,
    })),
  );
  const demoData =
    a.vehicle?.source === "fixture" ||
    a.diagnosis?.source === "fixture" ||
    (a.order?.groups ?? []).some((g) => g.lines.some((l) => l.source === "mock"));

  const report: ReportData = {
    lang,
    generatedAt: now.toISOString(),
    scannedAt: scan?.finishedAt ?? null,
    units: config.UNITS,
    currency: estimate?.currency ?? config.CURRENCY,
    vehicle: a.vehicle ? { year: a.vehicle.year, make: a.vehicle.make, model: a.vehicle.model, trim: a.vehicle.trim } : null,
    odometerKm: a.userOdometerKm,
    summary: diagnosis?.summaryForCustomer ?? null,
    headline: headlineFr ?? headlineEn,
    ...(fr && headlineEn && !headlineFr ? { headlineInEnglish: true } : {}),
    confidence: confidence ? { level: confidence.level, label: fr ? CONFIDENCE_LABEL_FR[confidence.label] : confidence.label } : null,
    redFlags: flags.map((r) => {
      const french = fr && scan ? customerFlagTextFr(r, scan, config.UNITS) : null;
      return { id: r.id, severity: r.severity, text: french ?? r.customerText, ...(fr && !french ? { inEnglish: true } : {}) };
    }),
    findings,
    emissions,
    couldntCheck: { unfinishedSelfTests, notes },
    recalls: {
      count: (a.recalls ?? []).length,
      items: (a.recalls ?? []).map((r) => ({ campaignNumber: r.campaignNumber, component: r.component, summary: r.summary })),
      lookupUrl: RECALL_LOOKUP_URL,
      note: text.recallNote,
    },
    costs: estimate
      ? { totals: estimate.totals, lines: estimate.lines.map((l) => ({ label: l.label, low: l.low, expected: l.expected, high: l.high, note: l.note })) }
      : null,
    parts,
    demoData,
    notice: a.diagnosis?.notice ?? null,
    disclaimer: [
      ...(diagnosis?.disclaimer ? [diagnosis.disclaimer] : []),
      text.symptoms,
    ],
  };
  if (check.share.showOffer && estimate?.tradeIn && estimate.tradeIn.baseSource !== "estimated") {
    const t = estimate.tradeIn;
    const whole = (n: number) =>
      fr
        ? new Intl.NumberFormat("fr-CA", { style: "currency", currency: estimate.currency, maximumFractionDigits: 0 }).format(Math.round(n))
        : formatMoney(Math.round(n), estimate.currency).replace(/\.00$/, "");
    report.offer = {
      base: t.base,
      suggested: t.suggested,
      deduction: t.deduction,
      explanation: t.explanation,
      repairChoice: {
        low: estimate.totals.low,
        high: estimate.totals.high,
        deduction: t.deduction,
        note: text.repairChoice(whole(estimate.totals.low), whole(estimate.totals.high), whole(t.deduction)),
      },
    };
  }
  return { ok: true, report };
}
