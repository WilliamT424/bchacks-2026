# Small accessibility and empty-state fixes

Severity: Low. Section: PLAN.md §16.

## What's wrong
- `src/app/page.tsx:227`: the PIN input has only a placeholder, no label.
- `NewAppraisalForm.tsx:240` and the home page's load error (`page.tsx:389`) have no `role="alert"`.
- `components/ReportFacts.tsx:96-104`: when every monitor is unsupported the "Self-tests" panel renders an empty list.
- `findings/page.tsx:132,141-163`: after "Change" the vehicle form can only be closed by saving it.

## What to change
- Add an `aria-label` or `<label>`, `role="alert"` on both errors, a "Not reported" line as the findings page has,
  and a Cancel button that sets `editing` back to false.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
