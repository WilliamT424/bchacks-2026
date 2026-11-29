# The trade-in appraisal skill

The Claude that runs inside the app gets a domain skill: a curated, versioned body of OBD-II and
appraisal know-how plus the app's house rules. It is what makes the AI explain a scan like a careful
appraisal technician and write like the copy deck, instead of working from a short generic prompt.

- **Where:** `src/lib/ai/skills/trade-in-appraisal/` (the content) and `src/lib/ai/skills/load.ts` (the loader).
- **Format:** Anthropic's SKILL.md layout (frontmatter with `name` and `description`, then Markdown, with
  `reference/` files). It could be uploaded as an Anthropic custom skill later without a rewrite, but today
  it is loaded into the system prompt of an ordinary Messages API call. No code execution, no new SDK.
- **Switch:** `AI_SKILL=on` (default) or `off`. Off uses the old `diagnose-v2` prompt unchanged.
- **Who uses it:** three tasks, each with its own contract in `tasks/`:
  - **diagnose**: `POST /api/appraisals/:id/diagnose` (`src/lib/ai/diagnose.ts`). `AI_SKILL=off` returns it to v2.
  - **explain-report**: `GET /api/reports/:reportId/explain` (verify page) and `GET /api/report/:token/explain`
    (customer report), in `src/lib/ai/explainReport.ts`. Model `AI_MODEL_EXPLAIN`.
  - **narrate-drive**: `POST /api/appraisals/:id/drive/narrate`, in `src/lib/ai/narrateDrive.ts`. Model
    `AI_MODEL_EXPLAIN`.
  The two newer tasks were written for the skill and always use it. Mock mode (`AI_MODE=mock`, the default and
  all tests) never calls the model.

## What's in it

| File | Always sent? | What it holds |
|---|---|---|
| `SKILL.md` | yes | Role, method, house rules (read-only, symptom not diagnosis, never accuse, no part numbers/prices/URLs, no invented TSBs or statistics) |
| `reference/wording.md` | yes | Dealer vs customer voice, neutral reset language, house phrases from the copy deck, units, no money amounts. The banned words are filled in from `BANNED_WORDS` in `src/lib/rules/copy.ts` |
| `tasks/diagnose.md` | yes (diagnosis) | The `submit_diagnosis` output contract |
| `tasks/explain-report.md` | yes (explanation) | The `submit_report_explanation` contract: summary, up to 4 points, up to 3 fair questions for the seller |
| `tasks/narrate-drive.md` | yes (narration) | The `submit_drive_narration` contract: summary, one point per given finding, up to 3 next steps |
| `reference/obd-semantics.md` | when needed | Pending, stored and permanent codes, MIL, readiness monitors, since-cleared counters, what a reset does and doesn't prove |
| `reference/dtc-families.md` | per code family | One `## <id>: <title>` section per family: reading codes, catalyst and O2, misfire, fuel and air, EVAP, cooling, EGR and secondary air, engine sensors, idle, charging, control module, transmission, network |
| `reference/evidence.md` | when there are codes | Ranking causes with freeze frame, live values, related codes, mileage and reset history |
| `reference/appraisal-impact.md` | when there are codes | Urgency and driveability definitions, reconditioning bands, buyer-side questions. No prices: the estimate module owns money |
| `reference/canada.md` | region `CA*` | km and °C, BC and Ontario light-duty emissions testing ended, Transport Canada recall lookup |

Source notes are HTML comments in each file (SAE J1979 and J2012, California BAR on permanent codes,
40 CFR Part 85 Subpart W on readiness, BC and Ontario government pages, Transport Canada). The loader strips
comments and the frontmatter, so the model never sees URLs.

## How sections are chosen

`selectSections(task, context)` in `load.ts` is a pure function of the request:

- **OBD-II semantics** when the memory was reset recently (same thresholds as `RF-CLEARED-RECENT`: under
  160 km, 10 warm-ups or 300 minutes, or the flag fired), any monitor is incomplete, or any code is permanent.
- **Reading codes** plus one **family section per family present**, by code range (`familyForCode`). A code with no
  family (manufacturer P1xxx, B and C codes) gets only "reading codes", which tells the model to be cautious.
- **Evidence** and **appraisal impact** when there is at least one code.
- **Canada** when the region starts with `CA`.

The hero Jetta gets: semantics, reading codes, catalyst and O2, evidence, impact (about 18.8k characters,
roughly 4.7k tokens). The clean Civic gets almost only the core (about 7k characters).

For the report explanation, OBD-II semantics is always sent (report readers need the basics), plus the families
and appraisal impact when there are codes; evidence is left out.

## Report explanation

- **Input:** the facts of a signed report payload (`reportFacts()`): vehicle, odometer, codes by kind, MIL,
  monitors, reset counters, red flags with evidence, whether the scan finished, demo flag. Never the VIN, report
  id, dates, app version or offer. The customer report builds the same payload from the appraisal.
- **Checks in code:** zod schema, URLs and part numbers scrubbed (`scrubText`), and any banned word sends the
  answer back for one rewrite. A second bad answer, a refusal or an API error gives the template.
- **Template** (`templateExplanation()`): copy-deck sentences for the red flags, the clean-car line, and fair
  questions for the seller. It is also the mock-mode answer.
- **Label:** the result's `label` says it is not part of the signed report. Show it.

## Test-drive narration

- **Input:** the drive summary and the `DriveFinding`s from `src/lib/drive`, as the phone computed them, plus the
  appraisal's vehicle (the same explicit fields as diagnosis, `vehicleForAi()`), units and region.
- **The AI only explains.** Post-checks drop points for findings that weren't sent, send the answer back once if
  a finding has no point, reject banned words, scrub URLs and part numbers, and sort points by severity.
- **Sections:** the code families for `codesSeen`, and the Canadian notes for a `CA` region. No evidence or
  appraisal-impact sections.
- **Template:** leads with the most severe finding; a drive with no findings says so and says what a short drive
  can't show.

## Caching and versioning

- The system prompt is two blocks: the **core** (SKILL.md, wording, task contract) with
  `cache_control: { type: "ephemeral" }`, then the **selection** for this scan. Tools render before the system
  prompt, so the strict tool schema plus the core is one stable prefix. Sonnet 5.5 caches prefixes from 512
  tokens; the core alone is about 1.7k. Check `usage.cache_read_input_tokens` (the eval prints it) to see hits.
- The diagnosis prompt version is `diagnose-v3+trade-in-appraisal@<schema>+<hash>`, where the hash covers every
  skill file. It is part of the `ai_cache` key, so **any edit to a skill file stops old cached answers being
  served**. No manual bump needed for text; bump `SKILL_SCHEMA` in `load.ts` only for structural changes.
- `AI_SKILL=off` keeps the version `diagnose-v2`, so on and off never share cache entries.
- The explanation's version is `explain-v1+<skill version>` and its cache key is the facts, kept 30 days.
  Narration is `narrate-v1+<skill version>`, cached 7 days by the whole request.

## Editing the skill safely

1. Edit the Markdown. Keep sentences short and factual. Any claim beyond common OBD-II knowledge needs a source
   in an HTML comment. Never add part numbers, brands, prices, URLs (outside comments) or banned words.
2. Adding a code family: add a `## <id>: <title>` section to `dtc-families.md`, add the id to `FAMILIES` and its
   code range to `P0_RANGES` in `load.ts`. Keep the causes in step with `kb/dtc.json`.
3. Run `npx vitest run tests/unit/ai/skills.test.ts`. The snapshots change on purpose when the text changes:
   read the diff, then update with `npx vitest run tests/unit/ai/skills.test.ts -u`.
4. The tests check: every KB code maps to a family section, the selection per demo scenario and eval case, the
   size budget (`SKILL_BUDGET`: core ≤ 12k characters, total ≤ 30k), no banned words, no part-number or URL
   patterns in what the model sees, sources present, and that any edit changes the version.

## A/B eval (live, costs money)

```bash
npm run eval:ai -- --skill on
```

```bash
npm run eval:ai -- --skill off
```

Each run sends the 10 cases in `scripts/eval-ai-cases.ts` (PLAN.md §13.7) and writes
`artifacts/eval-ai-<date>-skill-<on|off>.md` (pass bar, keywords, part numbers/URLs, tokens, cache reads,
estimated cost) and a `.json` with every answer, for a manual read of tone and honesty (start with the Jetta
and the F-150). Needs Anthropic credentials (`ANTHROPIC_API_KEY` in `.env.local`).

**Cost:** about $0.30 to $0.50 per run on `claude-sonnet-5-5` ($2/$10 per million tokens): roughly 10 cases ×
(4 to 7k input tokens + 2 to 4k output tokens), more if a repair attempt runs. The skill adds about 2 to 5k
input tokens per case, under a cent each. Worst case (every case repairs, long answers) about $3.50 per run.

**Status:** not run yet. The A/B was deliberately left for a human with a key (the session that built the skill
had no credentials and no approved spend). Record the results below when it has run.

| Run | Schema-valid | Cause keywords | Part #/URLs | Cost | Notes |
|---|---|---|---|---|---|
| skill off | not run | | | | |
| skill on | not run | | | | |
