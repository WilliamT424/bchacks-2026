// npm run demo:prewarm: warm the live AI cache before going on stage (PLAN.md §25).
// Start the app first (npm run dev or npm start) with AI_MODE=live in .env.local, then run this.
// It drives the running server over HTTP, so it uses the same code, database and .env.local as the demo.
//
//   npm run demo:prewarm                  hero demo car only (cleared-jetta)
//   npm run demo:prewarm -- --all         every demo car that has a scan
//   npm run demo:prewarm -- --parts       also warm the live parts search (web searches cost extra)
//   npm run demo:prewarm -- --url=http://localhost:3000
//
// Costs money in live mode: about a few cents per diagnosis, more with --parts. Answers are cached in the
// app's database, so the stage demo gets them instantly. Don't run `npm run db:reset` afterwards.
import fs from "node:fs";

for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(file)) process.loadEnvFile(file);
}

const args = process.argv.slice(2);
const has = (name) => args.includes(name);
const urlArg = args.find((a) => a.startsWith("--url="));
const BASE = (urlArg ? urlArg.slice("--url=".length) : "http://localhost:3000").replace(/\/$/, "");
const PIN = process.env.APP_PIN || "";
const HEADERS = { "content-type": "application/json", ...(PIN ? { "x-app-pin": PIN } : {}) };

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(BASE + path, { method, headers: HEADERS, body: body ? JSON.stringify(body) : undefined });
  } catch {
    console.error(`Can't reach the app at ${BASE}. Start it first (npm run dev or npm start), then run this again.`);
    process.exit(1);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error;
    throw new Error(`${method} ${path} failed (${res.status} ${err?.code ?? ""}): ${err?.message ?? "no details"}`);
  }
  return data;
}

async function newDemoAppraisal(scenarioId) {
  const { id } = await call("POST", "/api/demo/appraisals", { scenarioId });
  return id;
}

const { scenarios } = await call("GET", "/api/demo/scenarios");
const ids = has("--all")
  ? scenarios.filter((s) => s.expected.outcome === "scan").map((s) => s.id)
  : ["cleared-jetta"];

let problems = 0;
for (const scenarioId of ids) {
  const first = await call("POST", `/api/appraisals/${await newDemoAppraisal(scenarioId)}/diagnose`);
  if (first.source === "fixture") {
    console.log("The app is in AI_MODE=mock: it uses built-in sample answers, so there is nothing to warm.");
    console.log("Set AI_MODE=live (and ANTHROPIC_API_KEY) in .env.local, restart the app, then run this again.");
    process.exit(0);
  }
  if (first.source !== "ai") {
    problems++;
    console.log(`${scenarioId}: Claude was not reached (${first.source}). ${first.notice ?? ""}`);
    continue;
  }
  // A second appraisal of the same demo car asks the identical question, so it should come from the cache.
  const appraisalId = await newDemoAppraisal(scenarioId);
  const second = await call("POST", `/api/appraisals/${appraisalId}/diagnose`);
  const findings = second.diagnosis?.findings?.length ?? 0;
  console.log(`${scenarioId}: diagnosis ready (${findings} finding${findings === 1 ? "" : "s"}, model ${first.model}), cached: ${second.cached ? "yes" : "NO"}`);
  if (!second.cached) problems++;

  if (has("--parts")) {
    const { parts } = await call("POST", `/api/appraisals/${appraisalId}/parts`);
    const found = parts.filter((p) => p.recommended).length;
    console.log(`${scenarioId}: parts searched for ${parts.length} need${parts.length === 1 ? "" : "s"}, ${found} with a verified listing`);
  }
}

console.log(
  problems
    ? `\nDone with ${problems} problem(s) above. Check ANTHROPIC_API_KEY and AI_MODE in .env.local and the app's log.`
    : "\nDone. On stage, use the demo car (or the same odometer reading) so the app asks the same question and gets the cached answer.",
);
process.exit(problems ? 1 : 0);
