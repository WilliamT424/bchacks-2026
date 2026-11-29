# Frontend backlog

The UI team's queue (PLAN.md v2). The bots don't read this folder. Work top to bottom. Start with
`docs/frontend-handoff.md`, then `docs/api.md`. The backend for every item below is done unless noted.

## P0: the demo path (build in demo mode first, no car needed)

| Order | Task | Notes |
|---|---|---|
| 1 | `0000-190` shared UI components | Only the ones the P0 screens need (§16.5) |
| 2 | `0000-200` home and new appraisal | |
| 3 | `0000-210` connect and scan in demo mode | Uses the demo routes |
| 4 | `0000-220` findings | Red flags first, confidence with its "why" |
| 5 | `3000-010` Sign report button and QR code | New in v2 |
| 6 | `3000-020` public verify page | New in v2: the page the QR opens |
| 7 | `3000-030` "Check a copy" page | New in v2: an edited copy fails |
| 8 | `0000-370` settings and the "running on a {phone}" card | Part of the theme pitch |
| 9 | `0000-360` scan error and offline states | Text from `src/lib/errors/catalog.ts` |
| 10 | `0000-350` wire Connect adapter and the unsupported screen | After the orchestrator's Web Bluetooth transport (2000-010) lands |
| 11 | `0000-380` Playwright hero test, screenshots | Config already exists |

## P1: support (cut these first if time runs short)

| Task | Notes |
|---|---|
| `3000-040` test-drive screen | Logic in `src/lib/drive` (orchestrator) |
| `0000-240` diagnosis | Plain English and price impact; AI is support now |
| `0000-300` part rows and part sheet | |
| `0000-320` estimate | |
| `0000-340` customer report and QR | The share link `/r/[token]`, separate from the signed report |
| `0000-330` parts order | |

## Accessibility and polish (from the old planners)

The `1128-*` files are not separate tasks. They are a checklist to apply while building each screen above:
focus rings, skip link, `aria-live` for scan progress, contrast on red-flag cards, labelled icon buttons, loading
states. Delete each file once its rule holds on every screen it names.
