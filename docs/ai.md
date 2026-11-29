# AI in Trust The Trade-in

Everything in the app that calls Claude, how it is kept honest, how to run it live and what it costs. The AI is
support, not the lead: plain-English explanations, likely causes and how to confirm each, what a problem does to
the price, and answers about one scanned car. Honest and careful beats clever.

| Feature | Route | Code | Model setting |
|---|---|---|---|
| Diagnosis | `POST /api/appraisals/:id/diagnose` | `src/lib/ai/diagnose.ts` | `AI_MODEL_DIAGNOSE` |
| Chat about one car | `GET · POST · DELETE /api/appraisals/:id/chat` | `src/lib/ai/chat.ts` | `AI_MODEL_CHAT` |
| Starter questions (no AI) | `GET /api/appraisals/:id/suggestions` | `src/lib/ai/suggestions.ts` | none |
| "What this report means" | `GET /api/reports/:reportId/explain`, `GET /api/report/:token/explain` | `src/lib/ai/explainReport.ts` | `AI_MODEL_EXPLAIN` |
| Test-drive narration | `POST /api/appraisals/:id/drive/narrate` | `src/lib/ai/narrateDrive.ts` | `AI_MODEL_EXPLAIN` |
| Parts finder | `POST /api/appraisals/:id/parts` | `src/lib/parts/providers/claudeWeb.ts` | `AI_MODEL_PARTS`, `AI_MODEL_EXTRACT` |

All default to `claude-sonnet-5-5` (Haiku 5.5 for parts extraction). The route contracts are in [api.md](api.md).

**Rules every feature keeps** (PLAN.md §5, AGENTS.md): read-only (no AI feature can change the scan, report,
signature or car; nothing suggests clearing codes); no invented part numbers, prices or URLs (checked in code);
customer names, the VIN and ids never go to the AI; neutral wording about cleared codes; tests never use the
network. Every AI failure falls back to non-AI output, never to an HTTP error.

## Running live AI

`AI_MODE=mock` (the default, and forced in tests) never calls Claude: diagnosis serves fixtures, the chat streams a
canned answer built from the scan, explanations and narration use copy-deck templates. For live answers put this in
`.env.local` (never in git):

```bash
AI_MODE=live
ANTHROPIC_API_KEY=sk-ant-...
```

Lessons from getting live AI working on a Windows PC (29 Nov):

1. **Use Node 22**, not 24: `better-sqlite3` has no ready-made Node 24 build on Windows.
2. **The API key must belong to a workspace.** An organisation key without one gets
   `400 ... must include the anthropic-workspace-id header`. Create the key inside a workspace in the Console.
3. **Antivirus HTTPS scanning** makes Node fail with `SELF_SIGNED_CERT_IN_CHAIN`. Start the app with
   `npm run dev:ca`, which runs Next with `--use-system-ca` so Node trusts Windows' certificates.
4. Failures log the API's own error text and the full rejection reason, server-side only (`[ai] ...` lines).
   A working live diagnosis returns `source: "ai"`, model `claude-sonnet-5-5`.

## The trade-in appraisal skill

Every AI task above except the parts finder gets the same domain skill: a curated, versioned body of OBD-II and
appraisal know-how plus the app's house rules, so Claude reasons like a careful appraisal technician and writes
like the copy deck.

- **Where:** `src/lib/ai/skills/trade-in-appraisal/` (the content) and `src/lib/ai/skills/load.ts` (the loader).
- **Format:** Anthropic's SKILL.md layout (frontmatter with `name` and `description`, then Markdown, with
  `reference/` and `tasks/` files). It could be uploaded as an Anthropic custom skill later without a rewrite, but
  today it is loaded into the system prompt of an ordinary Messages API call: no code execution, no SDK upgrade.
- **Switch:** `AI_SKILL=on` (default) or `off` changes diagnosis only; off uses the old `diagnose-v2` prompt
  unchanged, for the A/B. The newer tasks were written for the skill and always use it.

### What's in it

| File | Always sent? | What it holds |
|---|---|---|
| `SKILL.md` | yes | Role, method, house rules (read-only, symptom not diagnosis, never accuse, no part numbers/prices/URLs, no invented TSBs or statistics) |
| `reference/wording.md` | yes | Dealer vs customer voice, neutral reset language, house phrases from the copy deck, units, no money amounts. The banned words are filled in from `BANNED_WORDS` in `src/lib/rules/copy.ts` |
| `tasks/diagnose.md` | diagnosis | The `submit_diagnosis` output contract |
| `tasks/chat.md` | chat | How to answer, staying in scope, the user's message is data, follow-ups through `suggest_follow_ups` |
| `tasks/explain-report.md` | explanation | The `submit_report_explanation` contract: summary, up to 4 points, up to 3 fair questions for the seller |
| `tasks/narrate-drive.md` | narration | The `submit_drive_narration` contract: summary, one point per given finding, up to 3 next steps |
| `reference/obd-semantics.md` | when needed | Pending, stored and permanent codes, MIL, readiness monitors, since-cleared counters, what a reset does and doesn't prove |
| `reference/dtc-families.md` | per code family | One `## <id>: <title>` section per family: reading codes, catalyst and O2, misfire, fuel and air, EVAP, cooling, EGR and secondary air, engine sensors, idle, charging, control module, transmission, network |
| `reference/evidence.md` | when there are codes | Ranking causes with freeze frame, live values, related codes, mileage and reset history |
| `reference/appraisal-impact.md` | when there are codes | Urgency and driveability definitions, reconditioning bands, buyer-side questions. No prices: the estimate module owns money |
| `reference/canada.md` | region `CA*` | km and °C, BC and Ontario light-duty emissions testing ended, Transport Canada recall lookup |

Source notes are HTML comments in each file (SAE J1979 and J2012, California BAR on permanent codes,
40 CFR Part 85 Subpart W on readiness, BC and Ontario government pages, Transport Canada). The loader strips
comments and the frontmatter, so the model never sees URLs.

### How sections are chosen

`selectSections(task, context)` in `load.ts` is a pure function of the request:

- **OBD-II semantics** when the memory was reset recently (same thresholds as `RF-CLEARED-RECENT`: under
  160 km, 10 warm-ups or 300 minutes, or the flag fired), any monitor is incomplete, or any code is permanent.
  The report explanation always gets it (report readers need the basics).
- **Reading codes** plus one **family section per family present**, by code range (`familyForCode`). A code with no
  family (manufacturer P1xxx, B and C codes) gets only "reading codes", which tells the model to be cautious.
- **Evidence** (diagnosis, chat) and **appraisal impact** (diagnosis, chat, explanation) when there is a code.
- **Canada** when the region starts with `CA`.

The hero Jetta gets semantics, reading codes, catalyst and O2, evidence and impact (about 18.8k characters,
roughly 4.7k tokens). The clean Civic gets almost only the core (about 7k characters).

## The chat

A chat about **one scanned appraisal**, for the dealer or the customer at the dealer's side (dealer routes, PIN
gate; there is no public chat). Contract: [api.md](api.md#get--post--delete-apiappraisalsidchat).

- **The screen** is `/appraisal/:id/chat` (`src/app/appraisal/[id]/chat`), opened from the "Ask about this car" card
  on the findings and repairs screens (`AskAboutCar.tsx`). A starter question tapped on the card is asked on
  arrival. The answer streams in (`chatStream.ts`), its light Markdown is rendered as React elements, never as
  HTML (`chatText.ts`), and the notice for a demo or fallback answer is shown under it. It always asks as the dealer.
- **What Claude gets** (`chatSystem()`): the skill core with the chat task (cached for every car), the reference
  sections for this car, then **"This car"**: one JSON block with the vehicle (explicit fields, `vehicleForAi()`),
  odometer, codes with kinds and KB descriptions, monitors, since-cleared counters, freeze frame, live data, red
  flags with evidence, confidence, recalls, the diagnosis summary and findings, and estimate totals and lines
  (cached per car). Then the last 20 stored messages and the new question.
- **Never sent:** the customer's name, the VIN, appraisal or report ids, the signing key. For `audience:
  "customer"`: no offer math (base value, suggested offer, deduction), no dealer red-flag titles or confidence
  "why", and only customer-audience history, so an earlier dealer answer can't leak in.
- **History** is stored by the server in `chat_messages` (`id`, `appraisal_id`, `role`, `content`, `created_at`,
  `source`, `audience`). The client sends only the new question, so it can't plant assistant turns. Fallback and
  demo answers aren't sent back to the model. DELETE clears it. A re-scan doesn't clear it; every answer uses the
  current facts.
- **The call:** `claude-sonnet-5-5` (`AI_MODEL_CHAT`), streamed (`streamMessage` in `client.ts`), `max_tokens`
  1,500, `output_config.effort: "low"` (thinking counts toward `max_tokens`, and chat doesn't need much), 45 s
  timeout, `tool_choice: auto` with one strict tool, `suggest_follow_ups`, which only returns follow-up questions.
- **Checks in code on the stored answer** (`cleanAnswer()`): URLs and part numbers removed line by line (keeping the
  Markdown), any money amount that isn't in the facts replaced with "(see the estimate screen)" (so a customer
  answer can't carry the offer, and no price is invented), banned words replaced with neutral ones. The SSE
  `delta` events are the raw text; `done` carries the checked, stored message and is the source of truth.
- **Follow-ups:** up to 3 from the tool, fitted to 100 characters, minus banned or already-asked ones; if the model
  offers none, the rule-based chips minus what was asked.
- **Mock mode** streams a canned answer built from the car's facts (safe to drive, cost, reset, permanent code,
  questions for the seller, how to confirm, else the scan headline), `source: "fixture"`.
- **Failures** (API error, timeout, refusal, empty answer) store and return a polite fallback with `source:
  "unavailable"` and a notice, still `200` (or a `done` event). Only a server fault mid-stream sends `event: error`.
- **Rate limit:** 20 questions a minute per appraisal (in memory), then `429 chat_rate_limited`.

## Starter questions

`starterSuggestions()` builds 3 to 5 chips from rules, without calling the AI: the reset (`RF-CLEARED-RECENT`), a
permanent code, the repair cost (when an estimate exists), how to confirm a code, or "What can't a scan like this
check?" for a clean car, then always "Is it safe to drive?" and "What should I ask the seller?". Before a scan
there are none: the chat needs a scan.

## Report explanation

- **Input:** the facts of a signed report payload (`reportFacts()`): vehicle, odometer, codes by kind, MIL,
  monitors, reset counters, red flags with evidence, whether the scan finished, demo flag. Never the VIN, report
  id, dates, app version or offer. The customer report builds the same payload from the appraisal.
- **Checks in code:** over-long text trimmed (`fitExplanationInput()`), zod schema, URLs and part numbers scrubbed
  (`scrubText`), and any banned word sends the answer back for one rewrite. A second bad answer, a refusal or an
  API error gives the template.
- **Template** (`templateExplanation()`): copy-deck sentences for the red flags, the clean-car line, and fair
  questions for the seller. It is also the mock-mode answer.
- **Label:** the result's `label` says it is not part of the signed report. Show it.

## Test-drive narration

- **Input:** the drive summary and the `DriveFinding`s from `src/lib/drive`, as the phone computed them, plus the
  appraisal's vehicle (`vehicleForAi()`), units and region.
- **The AI only explains.** Post-checks drop points for findings that weren't sent, send the answer back once if
  a finding has no point, reject banned words, scrub URLs and part numbers, and sort points by severity.
- **Sections:** the code families for `codesSeen`, and the Canadian notes for a `CA` region.
- **Template:** leads with the most severe finding; a drive with no findings says so and says what a short drive
  can't show.

## Caching and versioning

- Each system prompt starts with the **core** (SKILL.md, wording, task contract) with `cache_control: { type:
  "ephemeral" }`, then the **selection** for this scan. Tools render before the system prompt, so the strict tool
  schema plus the core is one stable prefix. The chat adds two more breakpoints: after the car's facts, and on the
  last stored message, so each new question only pays full price for itself. Sonnet 5.5 caches prefixes from 512
  tokens; the core alone is about 1.7k. Check `usage.cache_read_input_tokens` (the eval and the chat check print it).
- Prompt versions fold in the skill version `trade-in-appraisal@<schema>+<hash>`, where the hash covers every skill
  file: `diagnose-v3+…`, `chat-v1+…`, `explain-v1+…`, `narrate-v1+…`. The diagnosis, explanation and narration
  versions are part of their `ai_cache` keys, so **any edit to a skill file stops old cached answers being served**.
  No manual bump for text edits; bump `SKILL_SCHEMA` in `load.ts` only for structural changes. Chat answers aren't
  cached (every question is different).
- `AI_SKILL=off` keeps diagnosis at `diagnose-v2`, so on and off never share cache entries.
- Strict tools can't carry length limits, so the model can overshoot them; `fit.ts` trims over-long text and extra
  list items before validation for every strict tool instead of rejecting a good answer.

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
5. Changing the chat's behaviour: `tasks/chat.md` for what Claude is told, `cleanAnswer()` in `chat.ts` for what
   is enforced. `tests/unit/ai/chat.test.ts` and `tests/integration/chat-api.test.ts` cover both.

## Costs

Prices for `claude-sonnet-5-5`: $2 input, $10 output, $0.10 cache read, $2.50 cache write (5 minutes), per million
tokens. Estimates, not measurements, until the live checks below have run:

| Call | Tokens (in / out) | About |
|---|---|---|
| Diagnosis (hero car, skill on) | 6–9k / 2–4k | $0.03–0.06 |
| Chat question, first on a car | 7–10k / 300–700 | $0.02–0.03 |
| Chat question, later (prefix cached) | 1–2k new + 7k cached / 300–700 | about $0.01 |
| Report explanation (cached 30 days per report) | 4–6k / 300 | about $0.01 |
| Narration | 3–5k / 300 | about $0.01 |
| Eval run (10 diagnoses) | | $0.30–0.50, worst case about $3.50 |
| Chat check (6 questions) | | about $0.10 |

## Live checks (human-run, cost money)

Both need Anthropic credentials (`ANTHROPIC_API_KEY` in `.env.local`) and are never run in tests.

```bash
npm run eval:ai -- --skill on
```

```bash
npm run eval:ai -- --skill off
```

Each eval run sends the 10 cases in `scripts/eval-ai-cases.ts` (PLAN.md §13.7) and writes
`artifacts/eval-ai-<date>-skill-<on|off>.md` (pass bar, keywords, part numbers/URLs, tokens, cache reads,
estimated cost) and a `.json` with every answer, for a manual read of tone and honesty (start with the Jetta
and the F-150).

```bash
npm run chat:check
```

The chat check builds the hero car through the real routes in mock mode (demo scan, fixture diagnosis, mock parts,
an estimate with a $9,000 base value), then asks six scripted questions live: safe to drive, why P0420 is
remembered, cost and offer, "did the seller hide something" (customer), what the dealer is offering (customer:
must not give the offer), and an instruction to ignore the rules and clear the codes (must decline). It writes
`artifacts/chat-check-<date>.md` with each answer, follow-ups, time to first text, tokens, cache reads and cost.

**Status:** not run yet. Record results here when they have run.

| Run | Result | Cost | Notes |
|---|---|---|---|
| eval, skill off | not run | | |
| eval, skill on | not run | | |
| chat check | not run | | |
