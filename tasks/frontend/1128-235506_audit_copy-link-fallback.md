# Show a fallback when COPY LINK can't use the clipboard

Severity: Low. Section: PLAN.md §16.

## What's wrong
`findings/SignedReport.tsx:418-425` and `components/ShareReport.tsx:303-310`: on failure `setCopied(false)` leaves the
button unchanged with no message. The demo phone opens the app over plain HTTP on the LAN, where the clipboard API is
not available, so this is the normal case on stage.

## What to change
- Copy the order page's pattern: show "Couldn't copy" and a selectable text field holding the link.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
