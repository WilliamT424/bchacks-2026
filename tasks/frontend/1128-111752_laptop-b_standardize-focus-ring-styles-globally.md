# Standardize Focus Ring Styles Globally

## Why
Keyboard navigation is essential for accessibility (WCAG 2.4.7). Default browser focus outlines are often too subtle or inconsistent on custom-styled buttons and links, hindering user flow in a read-only inspection tool. This task ensures all interactive elements have high-visibility focus indicators without affecting layout functionality.
## What to change
Define a `--focus-ring` color variable in `src/styles/tokens.css` ensuring 3:1 contrast against the background. Add a `.btn:focus-visible`, `.link:focus-visible`, and `[tabindex]:focus-visible` utility pattern in `globals.css` (or update `tailwind.config.js` extend) to apply this ring with an appropriate offset. Ensure existing buttons on Diagnosis, Estimate, and Order pages inherit or explicitly use this style.
## Done when
Tabbing through the demo flow shows a clear, consistent colored ring around all focusable elements; automated contrast checker confirms the ring is visible against page backgrounds.
