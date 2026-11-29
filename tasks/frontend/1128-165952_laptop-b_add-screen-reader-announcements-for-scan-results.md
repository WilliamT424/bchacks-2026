# Add Screen Reader Announcements for Scan Results

## Why
The demo shows a critical red flag about cleared codes (P0420). For accessibility, screen readers need to announce these important status changes so users who can't see visual cues understand what's happening during the scan flow. This serves goal #1 (broken demo flow) and improves overall UX without requiring new screens or features.

## What to change
In the existing scan results page component(s), add `aria-live="polite"` regions around the status indicators and trouble code lists. Ensure any error/warning messages (like "codes cleared 9 miles ago") are wrapped in appropriate landmarks with role alerts/announcements so assistive technology users hear these critical findings immediately after a scan completes.

## Done when
Screen reader users can hear key scan results announced within 3 seconds of page load, and visual red flags have corresponding ARIA live regions that don't block screen readers from navigating other content.
