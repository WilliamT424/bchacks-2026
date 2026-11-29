# Devpost submission (draft, issue #6)

Draft text to paste into Devpost. Items marked **[TEAM]** need a person. Delete this note before pasting.

## Before submitting

- [ ] **[TEAM]** Confirm the deadline and time zone on Devpost
- [ ] **[TEAM]** Say what each member did (below, and the Team table in the README)
- [ ] **[TEAM]** Name the real car and phone used for the Bluetooth scan
- [ ] **[TEAM]** Say whether live AI mode was run, and cut the claim if not
- [ ] **[TEAM]** Record the demo video (outline below) and link it here and in the README
- [ ] **[TEAM]** Re-check the figure quoted under Inspiration
- [ ] Upload the screenshots from `docs/screenshots/`
- [x] The GitHub repo is public (checked 29 Nov 2026)

## Name and tagline

**Trust The Trade-in**: Car scans anyone can verify.

## Inspiration

A car with no warning light can still remember a fault. Dealers appraising a trade-in check paint, tires and glass but
often not the mechanical systems, and sellers and buyers have to take each other's word. Kelley Blue Book / vAuto
report that [28 % of reconditioning estimates miss actual costs by $750](https://b2b.kbb.com/resources/consistent-and-connected-appraisals-a-pathway-to-profitability-and-trust/).
Meanwhile, drawers are full of old phones that still have Bluetooth, a camera and a browser.

## What it does

Trust The Trade-in turns a retired Android phone into a read-only car scanner, using a Bluetooth OBD-II adapter.

- Reads fault codes (including permanent ones), self-test status and how long ago the codes were cleared.
- Flags what matters, such as codes cleared recently while a permanent fault is still in memory.
- Ranks likely repairs with AI, lists parts, estimates the cost and builds a parts order.
- Signs the scan. Anyone with the QR code can check that the report has not changed since it was signed.
- Compares two signed scans of the same car, for before and after a repair.
- Helps share it: a customer report, a listing summary for private sellers and a link preview card.
- Works as a PIN-protected kiosk on a service desk.

It never writes to the car: the command that clears codes is blocked, with a test.

## How it fits AFTERLIFE ("Give old tech a second life")

- **The scanner is an old phone.** A retired Android phone gets a new job as an inspection tool.
- **Old data gets a use.** Permanent codes, reset counters and readiness monitors already sit in the car.
- **Old cars get an honest story.** A buyer can see what the car reported, and check that nobody edited it.

## How we built it

- A web app in Next.js and TypeScript, with Tailwind, zod and SQLite (drizzle). Nothing to install on the phone.
- Web Bluetooth in Chrome talks to an ELM327 adapter. A mock adapter and demo cars let it run with no car.
- Red-flag rules are plain code, not AI. In live mode, the Claude API does the diagnosis and parts search, and NHTSA
  provides VIN decoding and recalls. Demo mode uses saved examples that are marked as demo data.
- Reports are signed with ECDSA P-256 and checked in the buyer's browser with WebCrypto.
- Tests with Vitest and Playwright.
- AI tools: we built it with Claude Code, plus local coding models (run through Cline with LM Studio or Ollama) that
  took small tasks from a queue in the repo overnight.

## Challenges we ran into

**[TEAM]** Keep what is true for you and add your own.

- Making a report trustworthy without overclaiming. A signature shows the report was not edited after it reached the
  server. It does not show the phone sent genuine data, and it is not a mechanical inspection.
- Wording that never accuses anyone: a disconnected battery resets the same counters as clearing codes.
- Supporting old phones and plain HTTP, where Bluetooth and the clipboard are not available.

## Accomplishments we're proud of

- A real-car Bluetooth scan from a phone's browser. **[TEAM]** car and phone.
- A buyer can verify a report with no account and no app.
- The whole demo runs with no car, adapter or API key.

## What we learned

**[TEAM]** In your own words.

## What's next

- Record a real test drive over Bluetooth (#116); today the test drive runs on demo cars only.
- A guided battery test (#118), the engine software ID in the signed report (#112) and Transport Canada recalls (#111).
- Test on more cars. So far Bluetooth scanning has worked on one.

## Built with

nextjs, react, typescript, tailwindcss, sqlite, drizzle, zod, web-bluetooth, webcrypto, claude, claude-code, nhtsa,
vitest, playwright

## Team

**[TEAM]** Name and what each person did.

## Demo video outline (about 2 minutes)

1. Hold up the old phone: "This was in a drawer."
2. Scan a car with no warning light (real car if possible, otherwise the demo Jetta and say it is demo data).
3. Show the red flags: P0420 still in memory, codes cleared recently.
4. Likely repairs, then the estimate.
5. Sign the report, scan the QR code with a second phone, show **Verified**.
6. Change one number in a copy of the data file and show it fails (**Check a report**).

A phone can only open the QR link if the app is served over public HTTPS (#5).
