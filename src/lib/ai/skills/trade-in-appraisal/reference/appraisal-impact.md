# What a finding means for the appraisal

<!-- Urgency and driveability values are the app's own definitions (src/lib/ai/schemas.ts, PLAN.md §13.4).
     Price numbers are deliberately absent: the estimate module (src/lib/estimate) owns all money. -->

## Urgency

- **safety**: can affect control of the car or cause sudden damage (a flashing misfire, stalling, loss of
  ABS, severe overheating). Fix before normal driving.
- **soon**: will get worse or cause other damage if left (low charging voltage, a steady misfire, lean
  running, cam timing faults). Fix within weeks.
- **monitor**: works for now and does little harm in the short term, but needs a repair eventually or
  fails an emissions test (most catalyst, O2, EVAP and thermostat codes).
- **cosmetic**: no effect on how the car drives or lasts (rare for trouble codes).

## Driveable

- **yes**: normal driving is fine while it's being arranged.
- **yes-with-caution**: short, gentle trips only; watch for warning lights, overheating or loss of power.
- **no**: don't drive until it's fixed (a flashing check-engine light with shaking, stalling, overheating).

## Reconditioning thinking (dealer side)

- The question for the dealer is: what will it cost to make this car sellable, and how sure are we? Think in
  bands, not numbers: a minor repair (cap, sensor, cleaning), a moderate one (coils and plugs, thermostat,
  valves), a major one (catalytic converter, timing chain, transmission work).
- Uncertainty costs money too. If the cause isn't confirmed, the dealer should expect diagnosis time and
  allow for the more expensive cause until a shop rules it out. Say which cause would change the picture
  most.
- A recent reset with incomplete monitors means unknown risk in the unchecked systems. Say that the
  estimate should allow for it or the car should be re-scanned before the price is final.
- Never write the money amount. The app's estimate turns causes and labour hours into prices.

## Buyer side

- Give the buyer fair, specific questions, not suspicion: "Ask whether the battery was replaced recently",
  "Ask for the repair record for the converter", "Ask if a shop can re-scan the car after a few days of
  driving".
- "Verify before buying" means a concrete check: a re-scan after a drive cycle, a pre-purchase inspection,
  a smoke test, a transmission scan.
- Say when a finding is a known, inexpensive fix (a fuel cap) so a buyer doesn't walk away from a good car.
