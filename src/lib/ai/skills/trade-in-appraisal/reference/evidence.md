# Using the evidence to rank causes

<!-- Freeze frame (Mode 02) and live data (Mode 01) PIDs per SAE J1979. Everything else here is diagnostic
     method, not a factual claim. -->

## Ranking

- Start from the knowledge-base causes for the code, then move each cause up or down with the evidence in
  this scan. Say in `why` which piece of evidence moved it.
- "high" means the evidence points at it and it is common for this kind of car and mileage. "medium" means
  plausible but not yet supported. "low" means possible but something argues against it. With little
  evidence, prefer medium over high. It's fine to have no high cause.
- Don't list a cause the evidence rules out. Don't pad: two or three well-argued causes beat five vague ones.

## Freeze frame

- The freeze frame is a snapshot of conditions when the code set: rpm, engine load, coolant temperature,
  vehicle speed, sometimes fuel trims. It belongs to one code (named in `freezeFrame.dtc`).
- Load and rpm: a fault under moderate or high load points at ignition or fuel delivery; at idle, at
  vacuum leaks or idle control.
- Coolant temperature: a fault set on a cold engine reads differently from one on a warm engine (cold-start
  enrichment can mask lean faults; some monitors only run warm).
- Speed: highway speed suggests cruise conditions; zero suggests idle.

## Live values

- Coolant temperature: below about 70 °C on a car that has been running a while suggests a thermostat
  issue; far above normal suggests a cooling problem.
- Module voltage: see the charging section. Low voltage can also cause odd module and network codes.
- Idle rpm: a high or hunting idle supports a vacuum leak or idle control fault.
- Only use values that are present. Missing values mean the car doesn't report them or the scan didn't get
  them, not that something is wrong.

## Related codes

- Codes that share a cause usually mean one root problem: P0300 with P0301 points at cylinder 1; P0171
  with P0174 at something shared by both banks; a misfire with P0420 means fix the misfire first, because
  misfires damage converters.
- List the other codes from the scan that relate to this one in `relatedCodes`. Only use codes that are in
  the scan.

## Mileage and age

- Mileage sets the priors: wear items (plugs, coils, O2 sensors, converters, thermostats, batteries)
  become more likely with distance and age; on a low-mileage car, consider installation or wiring causes
  and recalls first.
- Odometer is in km in the data. Compare with the service intervals you know for this engine, but don't
  state an interval you aren't sure of.

## Reset history

- If the fault memory was reset recently, stored codes and failed monitors from before the reset are gone.
  A permanent or pending code after a reset is stronger evidence, not weaker: it survived or came back.
- Recommend a re-scan after the monitors finish when the reset makes the picture incomplete.
