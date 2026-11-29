// Fits strict-tool inputs (submit_diagnosis and the smaller AI tasks) to their schemas' size limits before validation.
// Strict tool use can't carry maxLength / maxItems / minimum / maximum / pattern (client.ts strips them),
// so the model never sees those limits and can overshoot them by a few characters. Rejecting a whole good
// diagnosis for that wastes the call, so over-long text is shortened, extra list items are dropped and numbers
// are clamped here. Anything structurally wrong (missing fields, wrong enum values) still fails validation.
import "server-only";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

export function shorten(text: unknown, max: number): unknown {
  if (typeof text !== "string" || text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

const first = (list: unknown, max: number) => (Array.isArray(list) ? list.slice(0, max) : list);
const clamp = (n: unknown, lo: number, hi: number) => (typeof n === "number" ? Math.min(hi, Math.max(lo, n)) : n);

function fitPart(p: unknown): unknown {
  if (!isObj(p)) return p;
  return {
    ...p,
    partType: shorten(p.partType, 80),
    position: shorten(p.position, 60),
    qty: typeof p.qty === "number" ? Math.round(clamp(p.qty, 1, 16) as number) : p.qty,
    notes: shorten(p.notes, 240),
  };
}

function fitCause(c: unknown): unknown {
  if (!isObj(c)) return c;
  const hours = isObj(c.laborHours) ? { ...c.laborHours, low: clamp(c.laborHours.low, 0, 40), high: clamp(c.laborHours.high, 0, 40) } : c.laborHours;
  return {
    ...c,
    id: shorten(c.id, 60),
    title: shorten(c.title, 80),
    why: shorten(c.why, 400),
    confirmBy: Array.isArray(c.confirmBy) ? c.confirmBy.slice(0, 4).map((s) => shorten(s, 200)) : c.confirmBy,
    repair: shorten(c.repair, 200),
    parts: Array.isArray(c.parts) ? c.parts.slice(0, 8).map(fitPart) : c.parts,
    laborHours: hours,
  };
}

function fitFinding(f: unknown): unknown {
  if (!isObj(f)) return f;
  return {
    ...f,
    code: typeof f.code === "string" ? f.code.trim().toUpperCase() : f.code,
    title: shorten(f.title, 100),
    plainEnglish: shorten(f.plainEnglish, 500),
    causes: Array.isArray(f.causes) ? f.causes.slice(0, 5).map(fitCause) : f.causes,
    relatedCodes: first(f.relatedCodes, 6),
  };
}

export function fitDiagnosisInput(input: unknown): unknown {
  if (!isObj(input)) return input;
  return {
    ...input,
    summaryForDealer: shorten(input.summaryForDealer, 600),
    summaryForCustomer: shorten(input.summaryForCustomer, 600),
    findings: Array.isArray(input.findings) ? input.findings.map(fitFinding) : input.findings,
    generalNotes: Array.isArray(input.generalNotes) ? input.generalNotes.slice(0, 5).map((s) => shorten(s, 240)) : input.generalNotes,
    disclaimer: shorten(input.disclaimer, 240),
  };
}

// Shortens each string in a list and drops items past `max`. Non-lists pass through for zod to reject.
export const fitList = (list: unknown, max: number, maxLen: number): unknown =>
  Array.isArray(list) ? list.slice(0, max).map((s) => shorten(s, maxLen)) : list;

// submit_report_explanation (src/lib/ai/explainReport.ts): limits from ReportExplanationSchema.
export function fitExplanationInput(input: unknown): unknown {
  if (!isObj(input)) return input;
  return { ...input, summary: shorten(input.summary, 500), points: fitList(input.points, 4, 240), askTheSeller: fitList(input.askTheSeller, 3, 200) };
}

// submit_drive_narration (src/lib/ai/narrateDrive.ts): limits from DriveNarrationSchema.
export function fitNarrationInput(input: unknown): unknown {
  if (!isObj(input)) return input;
  return {
    ...input,
    summary: shorten(input.summary, 500),
    points: Array.isArray(input.points)
      ? input.points.slice(0, 12).map((p) => (isObj(p) ? { ...p, findingId: shorten(p.findingId, 60), text: shorten(p.text, 300) } : p))
      : input.points,
    nextSteps: fitList(input.nextSteps, 3, 200),
  };
}
