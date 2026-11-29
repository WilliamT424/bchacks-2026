# RepairSolutions2 vs Vouch

What Innova's free RepairSolutions2 (RS2) app does, where it is weak, and where Vouch is different. For the pitch,
the Devpost page (#6) and choosing features. Researched 29 Nov 2026 from Innova's site, help center and store
listings. Sources are at the bottom; "not confirmed" means we couldn't find it stated anywhere.

## What RS2 is

- Free, with no subscription. The paid extras are a vehicle history report ($9.99) and MOTOR repair info per VIN
  ($14.99 a month or $29.99 a year) [S2][S3][S4].
- Works **only with Innova or BLCKTEC tools**, not generic ELM327 adapters, and only as a phone app [S1].
- Works **only in the USA and Canada**, for 1996 to about 2022 vehicles [S1][S6][S20].
- Appears to need an account (the help center has login and sign-out articles) [S29]. Not confirmed as mandatory.

## Feature inventory

| RS2 feature | Needs | Vouch |
|---|---|---|
| Read codes (stored, pending, permanent) with plain definitions | Innova tool | Yes |
| **Erase codes** | Innova tool | **Never, by design** (mode 04 blocked, with a test) |
| Verified Fixes (ASE techs, primary code only) [S12][S17] | Innova tool | AI likely causes, labelled as not verified |
| Predicted repairs, maintenance schedule, warranty, cost to own [S13][S25][S26] | VIN only | No (needs data we don't have) |
| Recalls (NHTSA) and TSBs [S18] | VIN only | NHTSA recalls; Transport Canada planned (#111) |
| Emissions readiness light (green/yellow/red) [S9][S10] | Innova tool | Readiness verdict (#120) |
| Live data, up to 8 values, graph and record [S8] | Innova tool | Live values; test drive with plain findings (#116 for real cars) |
| Freeze frame [S7] | Innova tool | Yes |
| Battery and alternator test [S7][S11] | Some tools | Voltage red flag; guided test planned (#118) |
| ABS, SRS, TPMS, oil reset [S19] | Higher-tier tools | No (not standard OBD, and resets write to the car) |
| Save scans, compare before and after a repair [S1] | | Signed reports; handover compare (#43), repair proof (#115) |
| Share a report by text or email [S15] | | Signed report with QR, verifiable by anyone |
| Parts links (Innova's authorised retailers) [S12] | | Parts list and CSV order with real links only |
| Shop booking (RepairPal) [S23] | | No |
| English and Spanish [S29] | | English; French in progress (#53) |

## RS2's weak spots

- **Locked in.** It needs Innova hardware and only runs in the USA and Canada [S1][S6].
- **Narrow fixes.** Fix information covers only the first code. Reviewers call the guidance "mostly very general
  information" [S17][S21].
- **Built for one owner.** Its shared reports can't be checked by anyone else. It erases codes, and its docs don't
  mention any "recently cleared" warning [S2][S10][S15].
- **Canada second.** Recalls come from NHTSA, cost to own is in gallons, and there's no French [S18][S25][S29].
- **Commercial ties.** Parts links go only to Innova's authorised sellers [S12].

## Where Vouch is different

> "RepairSolutions2 helps you fix your own car. Vouch helps two strangers trust the same car."

1. **A report anyone can check.** It is signed and tied to the VIN the car reports, and a QR code opens the verify
   page. Built.
2. **The cleared-codes reveal.** Self-tests, distance and time since codes were cleared, and permanent codes all
   go into the report. Built.
3. **Read-only by design,** so a seller can let a buyer plug in safely (#117).
4. **Any cheap ELM327 adapter, in Chrome, on an old phone.** No install, no account, no Innova hardware.
5. **Trust over time:** handover re-scan (#43), engine software ID (#112) and repair proof (#115).
6. **Private-sale ready:** a listing summary (#113) and a link preview card (#114).
7. **Test drive in plain words,** not graphs. Demo built; real cars in #116.
8. **Canada-first:** km, CAD, Transport Canada recalls (#111) and French (#53).

## Sources

- S1 https://www.innova.com/pages/repairsolutions2
- S2 https://apps.apple.com/us/app/repairsolutions2/id1462864362
- S3 https://apppricinglab.com/iap/apple/1462864362
- S4 https://innova-electronics.helpscoutdocs.com/article/3471-do-i-need-a-subscription
- S6 https://help.repairsolutions.com/article/2278-repairsolutions2-which-countries-does-the-app-work-in
- S7 https://innova-electronics.helpscoutdocs.com/article/3314-innova-3210rs-knowledge-base
- S8 https://innova-electronics.helpscoutdocs.com/article/3320-innova-3210rs-setting-up-live-data
- S9 https://innova-electronics.helpscoutdocs.com/article/3321-innova-3210rs-how-to-check-your-led-readiness-for-emissions-testing
- S10 https://innova-electronics.helpscoutdocs.com/article/3322-innova-3210rs-i-m-monitors
- S11 https://help.repairsolutions.com/article/2282-repairsolutions2-where-are-the-service-functions-located
- S12 https://innova-electronics.helpscoutdocs.com/article/3525-repairsolutions2-verified-fixes
- S13 https://innova-electronics.helpscoutdocs.com/article/2727-repairsolutions2-how-to-view-predicted-repairs
- S15 https://help.repairsolutions.com/article/2512-repairsolutions2-emailing-check-engine-reports
- S17 https://help.repairsolutions.com/article/2285-repairsolutions2-why-does-my-first-code-have-information-but-my-additional-ones-do-not
- S18 https://innova.com/pages/rs2
- S19 https://innova.com/pages/master-comparison-chart
- S20 https://www.innova.com/coverage
- S21 https://justuseapp.com/en/app/1462864362/repairsolutions2/reviews
- S23 https://repairpal.com/partners/innova
- S25 https://innova-electronics.helpscoutdocs.com/article/2728-repairsolutions2-cost-to-own
- S26 https://innova-electronics.helpscoutdocs.com/article/2725-repairsolutions2-how-to-view-vehicle-warranty-details
- S29 https://help.repairsolutions.com/category/2252-repairsolutions2-support-features
