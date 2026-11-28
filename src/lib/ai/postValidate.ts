// Post-validation of a diagnosis, in code rather than in the prompt (PLAN.md §13.4):
// 1. every unique input code appears in exactly one finding (duplicates merged, extras dropped),
// 2. laborHours.low <= high, 3. causes sorted high → medium → low,
// 4. no URLs or part-number-looking strings in the text, 5. re-scan advice after a recent reset.
// Fixable problems are fixed and reported as warnings; a missing code is an error the caller can
// send back to the model for one repair attempt.
import "server-only";
import type { Cause, Diagnosis, DiagnosisRequest, Finding, Likelihood } from "./schemas";
import { DiagnosisSchema } from "./schemas";

export type PostValidation = { diagnosis: Diagnosis; warnings: string[]; errors: string[] };

const LIKELIHOOD_ORDER: Record<Likelihood, number> = { high: 0, medium: 1, low: 2 };
const KIND_ORDER = { stored: 0, pending: 1, permanent: 2 } as const;

export function rescanNote(units: "imperial" | "metric"): string {
  const drive = units === "metric" ? "an 80 km" : "a 50-mile";
  return `Re-scan after ${drive} mixed drive so the unfinished self-tests can complete.`;
}
const RESCAN_PATTERN = /\bre-?scan|scan (it )?again|drive cycle/i;

const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s)>\]]+/gi;
// Runs of letters/digits/dashes that look like part numbers, e.g. 06K-131-701-AB or FX-06K131701.
const TOKEN_PATTERN = /[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;
const UNIT_SUFFIX = /^\d+(?:rpm|kph|km|mph|mi|psi|kpa|ohms?|ms|hz|mm|cm|cc|hp|v)$/i;
const DTC_TOKEN = /^[PCBU][0-3][0-9A-F]{3}$/i;

export function looksLikePartNumber(token: string): boolean {
  if (token.length < 6 || DTC_TOKEN.test(token) || UNIT_SUFFIX.test(token)) return false;
  const digits = token.replace(/[^0-9]/g, "").length;
  const letterRuns = token.match(/[A-Za-z]+/g) ?? [];
  if (digits < 3 || letterRuns.length === 0) return false;
  // Ordinary words ("50-mile", "4-cylinder") have long letter runs; part numbers don't.
  return Math.max(...letterRuns.map((r) => r.length)) <= 3;
}

// Removes URLs and part-number-looking tokens. Returns the cleaned text and what was removed.
export function scrubText(text: string): { text: string; removed: string[] } {
  const removed: string[] = [];
  let out = text.replace(URL_PATTERN, (m) => {
    removed.push(m);
    return "";
  });
  out = out.replace(TOKEN_PATTERN, (m) => {
    if (!looksLikePartNumber(m)) return m;
    removed.push(m);
    return "";
  });
  if (removed.length === 0) return { text, removed };
  return { text: out.replace(/\s{2,}/g, " ").replace(/\s+([.,;:)])/g, "$1").trim(), removed };
}

function scrubDiagnosis(d: Diagnosis, warnings: string[]): Diagnosis {
  const clean = (value: string, where: string, fallback = ""): string => {
    const { text, removed } = scrubText(value);
    if (removed.length) warnings.push(`Removed ${removed.join(", ")} from ${where}`);
    return text || fallback;
  };
  return {
    summaryForDealer: clean(d.summaryForDealer, "summaryForDealer"),
    summaryForCustomer: clean(d.summaryForCustomer, "summaryForCustomer"),
    generalNotes: d.generalNotes.map((n, i) => clean(n, `generalNotes[${i}]`)).filter(Boolean),
    disclaimer: clean(d.disclaimer, "disclaimer"),
    findings: d.findings.map((f) => ({
      ...f,
      title: clean(f.title, `${f.code}.title`, f.code),
      plainEnglish: clean(f.plainEnglish, `${f.code}.plainEnglish`),
      causes: f.causes.map((c) => ({
        ...c,
        title: clean(c.title, `${f.code}/${c.id}.title`, "Possible cause"),
        why: clean(c.why, `${f.code}/${c.id}.why`),
        confirmBy: c.confirmBy.map((s, i) => clean(s, `${f.code}/${c.id}.confirmBy[${i}]`, "Inspect and test")),
        repair: clean(c.repair, `${f.code}/${c.id}.repair`),
        parts: c.parts.map((p) => ({
          ...p,
          partType: clean(p.partType, `${f.code}/${c.id}.partType`, "Part"),
          position: p.position === undefined ? undefined : clean(p.position, `${f.code}/${c.id}.position`) || undefined,
          notes: p.notes === undefined ? undefined : clean(p.notes, `${f.code}/${c.id}.notes`) || undefined,
        })),
      })),
    })),
  };
}

function fixCauses(f: Finding, warnings: string[]): Cause[] {
  const causes = f.causes.map((c) => {
    if (c.laborHours.low <= c.laborHours.high) return c;
    warnings.push(`${f.code}/${c.id}: swapped laborHours low/high`);
    return { ...c, laborHours: { low: c.laborHours.high, high: c.laborHours.low } };
  });
  const sorted = [...causes].sort((a, b) => LIKELIHOOD_ORDER[a.likelihood] - LIKELIHOOD_ORDER[b.likelihood]);
  if (sorted.some((c, i) => c !== causes[i])) warnings.push(`${f.code}: re-sorted causes by likelihood`);
  // Cause ids must be unique within the finding.
  const seen = new Set<string>();
  return sorted.map((c) => {
    let id = c.id;
    for (let n = 2; seen.has(id); n++) id = `${c.id}-${n}`;
    seen.add(id);
    return id === c.id ? c : { ...c, id };
  });
}

export function postValidate(input: Diagnosis, request: DiagnosisRequest): PostValidation {
  const warnings: string[] = [];
  const errors: string[] = [];

  // Rule 1: exactly one finding per unique input code; kinds come from the scan, not the model.
  const kindsByCode = new Map<string, Set<keyof typeof KIND_ORDER>>();
  for (const d of request.dtcs) {
    const set = kindsByCode.get(d.code) ?? new Set();
    set.add(d.kind);
    kindsByCode.set(d.code, set);
  }
  const merged = new Map<string, Finding>();
  for (const f of input.findings) {
    const code = f.code.toUpperCase();
    if (!kindsByCode.has(code)) {
      warnings.push(`Dropped finding for ${code}: not in the scan`);
      continue;
    }
    const existing = merged.get(code);
    if (existing) {
      warnings.push(`Merged duplicate finding for ${code}`);
      merged.set(code, { ...existing, causes: [...existing.causes, ...f.causes].slice(0, 5) });
    } else {
      merged.set(code, { ...f, code });
    }
  }
  for (const code of kindsByCode.keys()) {
    if (!merged.has(code)) errors.push(`Missing a finding for ${code}. Every input code needs exactly one finding.`);
  }

  const findings: Finding[] = [];
  for (const [code, kinds] of kindsByCode) {
    const f = merged.get(code);
    if (!f) continue;
    const scanKinds = [...kinds].sort((a, b) => KIND_ORDER[a] - KIND_ORDER[b]);
    if (scanKinds.join() !== [...f.kinds].sort((a, b) => KIND_ORDER[a] - KIND_ORDER[b]).join()) {
      warnings.push(`${code}: kinds set from the scan (${scanKinds.join(", ")})`);
    }
    // Rules 2 and 3.
    findings.push({ ...f, kinds: scanKinds, causes: fixCauses(f, warnings) });
  }

  // Rule 4.
  let diagnosis = scrubDiagnosis({ ...input, findings }, warnings);

  // Rule 5: no codes, but the memory was reset recently → advise a re-scan after a drive.
  const clearedRecently = request.redFlags.some((r) => r.id === "RF-CLEARED-RECENT");
  if (request.dtcs.length === 0 && clearedRecently && !diagnosis.generalNotes.some((n) => RESCAN_PATTERN.test(n))) {
    warnings.push("Added re-scan advice (codes were reset recently)");
    diagnosis = { ...diagnosis, generalNotes: [...diagnosis.generalNotes.slice(0, 4), rescanNote(request.units)] };
  }

  const parsed = DiagnosisSchema.safeParse(diagnosis);
  if (!parsed.success) {
    errors.push(`Diagnosis invalid after post-validation: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
    return { diagnosis, warnings, errors };
  }
  return { diagnosis: parsed.data, warnings, errors };
}
