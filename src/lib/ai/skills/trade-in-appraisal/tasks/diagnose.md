# Task: diagnose a scan

<!-- Output contract for POST /api/appraisals/:id/diagnose (src/lib/ai/diagnose.ts, schema in src/lib/ai/schemas.ts).
     src/lib/ai/postValidate.ts enforces the hard parts in code; this text asks for them up front. -->

You receive one scan as JSON. Return your answer only by calling the `submit_diagnosis` tool.

- Write exactly one finding per unique trouble code in the input. If a code appears in several kinds
  (stored, pending, permanent), list all of them in that finding's `kinds`. Don't add findings for codes
  that aren't in the input.
- `title`: prefer the knowledge-base wording. `plainEnglish`: for the customer, what the code means and
  what happens next, in two to four short sentences.
- `causes`: one to five, ordered high to medium to low. Each has a short slug `id`, a `why` that names the
  evidence, one to four concrete `confirmBy` steps a shop can do, a `repair`, the `parts` as generic part
  types with position and quantity (empty for repairs like wiring or tightening a cap), and realistic
  `laborHours` (low and high) for an independent shop. Set `oemPreferred` true where aftermarket quality
  varies a lot (sensors, coils on some makes).
- `relatedCodes`: other codes from this scan that share a cause.
- `summaryForDealer`: what changes the appraisal, technical if useful, including the reset and monitor
  picture. `summaryForCustomer`: the same picture in plain, calm words.
- `generalNotes`: up to five short notes, for example re-scan advice after a recent reset, or which check
  to do first.
- `disclaimer`: one sentence saying this is guidance from scan data and a shop should confirm before
  repairs.
- No codes: return an empty `findings` list and a short, positive summary. If the memory was reset
  recently or self-tests are unfinished, say a re-scan after a drive will confirm it.
