# Add ARIA Live Region to Scan Page Status Updates

## Why
WCAG 4.1.3 requires programmatic announcements for status messages so screen readers can announce dynamic changes (e.g., "Connecting...", "Connected"). The scan page is the first step of the demo flow; without this, visually impaired users cannot perceive connection state changes via audio alone. This complements queued tasks like focus rings and contrast fixes by addressing dynamic content announcements not covered by static accessibility rules.

## What to change
In `src/app/appraisal/[id]/scan/page.tsx`, add a `<div role="status" aria-live="polite" className="sr-only">` below the connection indicator button or status text. Update its inner text content whenever the OBD connection state variable changes (Disconnected, Connecting, Scanning, Connected). Ensure the text updates without causing layout shifts and use existing design tokens for font size/color so it doesn't distract visually while remaining audible to assistive tech.

## Done when
Screen reader announces "OBD device connected" or similar status change immediately after a state update; visual text matches the announcement exactly with no flashing content.
