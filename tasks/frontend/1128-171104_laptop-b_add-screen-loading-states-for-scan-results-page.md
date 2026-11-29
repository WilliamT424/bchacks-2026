# Add Screen Loading States for Scan Results Page

## Why
The demo flow requires showing "red flag 'codes cleared 9 miles ago, P0420 still in memory'" during the scan process. If there are no loading indicators, users will stare at a blank page while data loads, which hurts accessibility and perceived performance for screen readers and visually impaired users.

## What to change
In `src/app/results` or equivalent scan-results page: Add Tailwind-based skeleton loaders for car info cards (VIN, mileage) and trouble code list items. Ensure all interactive elements have visible focus states with high-contrast ring colors matching current brand guidelines. Add `aria-busy="true"` during data fetching and `aria-live="polite"` region for status messages like "Scanning...".

## Done when
Playwright test verifies screen shows loading skeleton within 1 second of page mount, focus outlines appear on all buttons/links, and aria attributes are present in DOM inspector.
