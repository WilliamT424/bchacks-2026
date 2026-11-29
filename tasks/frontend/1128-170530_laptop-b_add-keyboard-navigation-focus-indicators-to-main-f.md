# Add Keyboard Navigation Focus Indicators to Main Forms

## Why
The hackathon demo requires users to navigate through scan → diagnosis → parts → estimate flows quickly. Keyboard navigation must work seamlessly for appraisers using shortcuts or assistive tech. This is a small accessibility polish that prevents demo blockers and serves §16 UI goals in PLAN.md.

## What to change
Add `.focus-visible` class improvements to all form inputs, buttons, and interactive elements on the scan results page, parts list, and estimate screens. Ensure focus rings are visible (contrast > 3:1) when tabbing through controls without mouse hovering. Add `tabIndex="0"` to any skip-link anchors for screen reader users.

## Done when
Tab navigation cycles through all interactive elements on main demo pages, and no keyboard user gets lost navigating the scan-diagnosis-parts-estimate flow.
