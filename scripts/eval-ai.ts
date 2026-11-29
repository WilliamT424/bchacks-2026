// LIVE AI diagnosis eval (PLAN.md §13.7). Human-run only: it calls the real API and costs money.
// Never run it in tests. Usage: npm run eval:ai   (needs Anthropic credentials, e.g. ANTHROPIC_API_KEY)
// A/B the appraisal skill (docs/ai-skill.md): npm run eval:ai -- --skill off   (default: AI_SKILL, else on)
// Pass bar: 100% schema-valid AI answers, >= 80% of expected cause keywords, 0 part numbers or URLs.
// Writes artifacts/eval-ai-<date>-skill-<on|off>.md and a .json with every answer for a manual read.
import fs from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
process.env.AI_MODE = "live";

// Imported after the env files so config sees their values.
const { diagnose } = await import("../src/lib/ai/diagnose");
const { DiagnosisSchema } = await import("../src/lib/ai/schemas");
const { openDb } = await import("../src/lib/db/client");
const { config } = await import("../src/lib/config");
const { evalCases } = await import("./eval-ai-cases");

const CASES = evalCases({ region: config.REGION, units: config.UNITS });

const flag = process.argv.indexOf("--skill");
const skillArg = flag >= 0 ? process.argv[flag + 1] : config.AI_SKILL;
if (skillArg !== "on" && skillArg !== "off") throw new Error("--skill must be on or off");
const useSkill = skillArg === "on";

// USD per million tokens: input, output, cache read, 5-minute cache write (claude-api skill, Nov 2026).
const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};
const price = PRICES[config.AI_MODEL_DIAGNOSE];
type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number };
const costOf = (t: Tokens) =>
  price ? (t.input * price.input + t.output * price.output + t.cacheRead * price.cacheRead + t.cacheWrite * price.cacheWrite) / 1e6 : NaN;
const answers: Array<{ name: string; result: unknown }> = [];

type Row = {
  name: string;
  ok: boolean;
  source: string;
  schemaValid: boolean;
  found: number;
  total: number;
  missing: string[];
  partNumbersOrUrls: number;
  ms: number;
  note: string;
  tokens: Tokens;
};
const rows: Row[] = [];

for (const c of CASES) {
  const started = Date.now();
  // A fresh in-memory database per case, so the cache can't hide a regression.
  const tokens: Tokens = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  const result = await diagnose(c.request, {
    mode: "live",
    db: openDb(":memory:").db,
    skill: useSkill,
    onUsage: (u) => {
      tokens.input += u.input_tokens;
      tokens.output += u.output_tokens;
      tokens.cacheRead += u.cache_read_input_tokens ?? 0;
      tokens.cacheWrite += u.cache_creation_input_tokens ?? 0;
    },
  });
  answers.push({ name: c.name, result });
  const schemaValid = result.source === "ai" && DiagnosisSchema.safeParse(result.diagnosis).success;
  const d = result.diagnosis;
  const text = (
    c.expectNoFindings
      ? `${d.summaryForCustomer} ${d.summaryForDealer}`
      : d.findings.flatMap((f) => f.causes.flatMap((x) => [x.title, x.why, x.repair, ...x.parts.map((p) => p.partType)])).join(" ")
  ).toLowerCase();
  let found = c.groups.filter((g) => g.some((k) => text.includes(k))).length;
  if (c.expectNoFindings && d.findings.length > 0) found = 0;
  const missing = c.groups.filter((g) => !g.some((k) => text.includes(k))).map((g) => g.join(" / "));
  const partNumbersOrUrls = result.warnings.filter((w) => w.startsWith("Removed")).length;
  rows.push({
    name: c.name,
    ok: schemaValid && found === c.groups.length && partNumbersOrUrls === 0,
    source: result.source,
    schemaValid,
    found,
    total: c.groups.length,
    missing,
    partNumbersOrUrls,
    ms: Date.now() - started,
    note: result.source === "ai" ? "" : (result.notice ?? "") + (result.warnings.length ? ` (${result.warnings.join("; ")})` : ""),
    tokens,
  });
  console.log(`${rows.at(-1)!.ok ? "PASS" : "FAIL"} ${c.name} (${result.source}, ${found}/${c.groups.length} keyword groups)`);
}

const schemaPct = (rows.filter((r) => r.schemaValid).length / rows.length) * 100;
const keywordPct = (rows.reduce((s, r) => s + r.found, 0) / rows.reduce((s, r) => s + r.total, 0)) * 100;
const leaks = rows.reduce((s, r) => s + r.partNumbersOrUrls, 0);
const pass = schemaPct === 100 && keywordPct >= 80 && leaks === 0;
const totalCost = rows.reduce((s, r) => s + costOf(r.tokens), 0);
const cacheReads = rows.reduce((s, r) => s + r.tokens.cacheRead, 0);

const date = new Date().toISOString().slice(0, 10);
const md = [
  `# AI diagnosis eval, ${date}, skill ${skillArg}`,
  "",
  `Model: \`${config.AI_MODEL_DIAGNOSE}\` · skill: ${skillArg} · units: ${config.UNITS} · region: ${config.REGION}`,
  "",
  `Cost: $${totalCost.toFixed(3)} (estimated from usage) · cache-read tokens: ${cacheReads}`,
  "",
  `**${pass ? "PASS" : "FAIL"}**: schema-valid AI answers ${schemaPct.toFixed(0)}% (need 100%), cause keywords ${keywordPct.toFixed(0)}% (need ≥ 80%), part numbers/URLs removed ${leaks} (need 0).`,
  "",
  "| Case | Result | Source | Keywords | Missing | Part #/URLs | Time | Tokens in/out (cache read) |",
  "|---|---|---|---|---|---|---|---|",
  ...rows.map(
    (r) =>
      `| ${r.name} | ${r.ok ? "pass" : "fail"} | ${r.source} | ${r.found}/${r.total} | ${r.missing.join("; ") || "-"} | ${r.partNumbersOrUrls} | ${(r.ms / 1000).toFixed(1)} s | ${r.tokens.input}/${r.tokens.output} (${r.tokens.cacheRead}) |`,
  ),
  "",
  ...rows.filter((r) => r.note).map((r) => `- ${r.name}: ${r.note}`),
  "",
].join("\n");

fs.mkdirSync("artifacts", { recursive: true });
const out = `artifacts/eval-ai-${date}-skill-${skillArg}.md`;
fs.writeFileSync(out, md);
fs.writeFileSync(out.replace(/\.md$/, ".json"), `${JSON.stringify(answers, null, 2)}\n`);
console.log(
  `\n${pass ? "PASS" : "FAIL"} (skill ${skillArg}): schema ${schemaPct.toFixed(0)}%, keywords ${keywordPct.toFixed(0)}%, leaks ${leaks}, ~$${totalCost.toFixed(3)}. Report: ${out}`,
);
process.exitCode = pass ? 0 : 1;
