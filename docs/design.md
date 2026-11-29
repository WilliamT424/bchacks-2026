# Design system

Trust The Trade-in looks like a native iOS 26 app in dark mode. It runs in Chrome on old Android phones, so it imitates the look
with plain CSS rather than relying on Apple fonts or materials. The source of truth is `src/styles/tokens.css`,
`src/styles/globals.css`, `tailwind.config.js` and `src/components/ui.tsx`. This page explains how to use them.

## Principles

- **Dark, flat, quiet.** The background is black. Content sits on dark-grey inset cards. There are no gradients,
  glows or drop shadows on content. Levels are separated by colour, the way iOS does it.
- **One accent.** Blue is the only brand colour. It marks what you can tap: links, the main button, the current step.
  Green, orange and red mean status only, and always come with an icon and a word (severity is never colour alone).
- **Type does the hierarchy.** Use the iOS text styles. Large bold titles, 17 px body, 15 px secondary, 13 px
  footnotes. Never use all caps for headings.
- **Glass is for chrome, not content.** The navigation bar buttons and the bottom toolbar are blurred glass over a plain
  gradient "scroll edge". Cards are opaque.

## Colour tokens

| Tailwind | Token | Value | Use |
|---|---|---|---|
| `bg-bg` | `--bg` | `#000000` | Page background |
| `bg-surface` | `--surface` | `#1C1C1E` | Cards (inset grouped sections) |
| `bg-surface-2` | `--surface-2` | `#2C2C2E` | Tiles and wells inside cards |
| `bg-surface-3` | `--surface-3` | `#3A3A3C` | Pressed states, the selected segment |
| `bg-fill` / `bg-fill-strong` | `--fill` | grey at 24% / 36% | Inputs, search, chips, segmented tracks (works on black and on cards) |
| `text-fg` | `--text` | `#FFFFFF` | Primary text |
| `text-muted` | `--text-muted` | `#98989F` | Secondary text (AA on every surface) |
| `text-faint` | `--text-faint` | `#8E8E93` | Placeholders and chevrons only. Not on `surface-2` (fails AA there) |
| `text-accent` | `--accent` | `#2997FF` | Links and tinted text |
| `bg-accent-fill` | `--accent-fill` | `#0071E3` | Filled buttons (white text passes AA; iOS's `#0A84FF` would not) |
| `bg-accent-soft` | `--accent-soft` | blue at 16% | Tinted buttons, selected chips |
| `text-ok` `text-warn` `text-bad` `text-info` | | `#30D158` `#FFB340` `#FF6961` `#64D2FF` | Status, with matching `--*-fill` tints |
| `divide-separator` / `.ios-rows` | `--separator` | grey at 65% | Hairlines |

Status colours are Apple's increased-contrast variants, so text on their tinted fills still meets WCAG AA.
Printing switches every token to a light palette (`@media print` in `tokens.css`), so paper stays white.

## Type

Font stack: SF Pro on Apple devices, Inter (bundled) everywhere else, with slight negative tracking.
Codes, VINs and part numbers use `font-mono-code` (SF Mono, then JetBrains Mono). Big numbers use
`font-rounded tnum` (SF Pro Rounded where available), like the Health and Fitness apps.

| Class | Size / line | Weight | Use |
|---|---|---|---|
| `text-large-title` | 34 / 41 | bold | One per screen: the page `h1` (PageShell does this) |
| `text-title1` | 28 / 34 | bold | Hero numbers and verdicts |
| `text-title2` | 22 / 28 | bold | Sub-screen titles, empty-state titles |
| `text-title3` | 20 / 25 | semibold | Section headers above cards (`Panel` title) |
| `text-headline` | 17 / 22 | semibold | Row titles that need weight, card titles |
| `text-[17px]` / `text-body` | 17 / 22 | regular | Body and list rows |
| `text-[15px]` / `text-subhead` | 15 / 20 | regular | Secondary lines, notices, descriptions |
| `text-[13px]` / `text-footnote` | 13 / 18 | regular | Footnotes under cards, pills, captions |

## Layout

- Page margins: 16 px on phones, 20 px from `sm`. Content max width 720 px.
- Sections are 36 px apart (`space-y-9` in `PageShell`). Section header sits 10 px above its card.
- Cards: `rounded-lg` (26 px), `bg-surface`, padding 16 px, or `flush` with rows.
- Rows: at least 48 px tall (52 px when tappable), 16 px side padding, hairlines inset from the left
  (`<Rows>` / `.ios-rows`; pass `icons` when rows lead with an `IconTile`).
- Tiles inside cards: `rounded-md` (16 px), `bg-surface-2`.
- Tap targets: 44 px minimum.

## Components (`src/components/ui.tsx`)

- `PageShell`: navigation bar, large title, content, and an optional floating bottom toolbar (`footer`).
  - `back` renders a round glass back button (chevron only, with an accessible label).
  - `action` goes on the right of the bar. Use `navButton` (glass capsule with text) or `navIconButton` (round,
    give it an `aria-label`).
  - A plain-string `title` also shows small in the bar once the large title scrolls away.
- Buttons, all capsules 50 px tall:
  - `primaryButton`: filled blue. One per screen, for the next step.
  - `secondaryButton`: grey fill, white label.
  - `tintedButton`: blue label on a soft blue fill, for actions inside cards.
  - `ghostButton`: blue text only, for inline actions.
- `Panel` (section with header, card and footnote), `SectionHeader`, `Rows`, `Row`, `Field` (label left, value
  right in grey, like Settings → About), `Stat`, `StatTile`, `IconTile` (Settings-style coloured square; colours from `TILE`).
- `Pill` (tinted capsule), `SeverityBadge`, `LikelihoodMeter`, `CodeChip`, `VinDisplay`.
- `Notice` (tinted banner with icon), `Spinner` (iOS activity indicator), `Loading`, `ErrorState`.
- `StepBar`: the appraisal steps as an iOS segmented control. Six equal segments, number above label, never scrolls.
- Yes/no settings use a switch (`<input type="checkbox" role="switch" className="ios-switch">`). Checkboxes are for
  picking several items from a list.
- Inputs: `inputClass` (filled, no border, blue focus ring) and `labelClass`.

## Do and don't

- Do put the page's one main action in the bottom toolbar as a `primaryButton`.
- Do write values in `text-muted` and labels in `text-fg` in label–value rows.
- Do keep QR codes dark-on-white on a white rounded tile, so phones can scan them.
- Don't use borders around cards, coloured left borders, shadows on content, or new hex colours in pages. Add a
  token instead.
- Don't use all caps, pixel fonts or decorative illustrations. Use lucide icons at 18 to 22 px.
