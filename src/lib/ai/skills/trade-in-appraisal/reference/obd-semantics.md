# OBD-II semantics: codes, monitors and resets

<!-- Sources:
     - SAE J1979 / ISO 15031-5 (OBD-II services): Mode 01 PID 01 (MIL and monitor status), PID 21 (distance
       with MIL on), PID 30 (warm-ups since codes cleared), PID 31 (distance since codes cleared), PID 4E (time
       since codes cleared), Mode 03 (stored), Mode 07 (pending), Mode 0A (permanent), Mode 04 (clear).
     - California BAR, "Permanent Diagnostic Trouble Codes", Fall 2019 newsletter:
       https://www.bar.ca.gov/arsc/newsletters/newsletter/fall-2019/permanent-diagnostic-trouble-codes
       (permanent codes can't be cleared by a scan tool or a battery disconnect; they clear when the monitor
       runs and passes; Smog Check applies them to 2010 and newer vehicles).
     - 40 CFR Part 85 Subpart W (I/M OBD checks): https://www.ecfr.gov/current/title-40/chapter-I/subchapter-C/part-85/subpart-W
       (US inspections allow at most one unset readiness monitor for model year 2001 and newer, two for 1996-2000).
     - Texas DPS, "Ready or Not": https://www.dps.texas.gov/section/vehicle-inspection/faq/ready-or-not (same thresholds). -->

## Kinds of trouble codes

- **Pending** (Mode 07): the computer saw a fault once and is double-checking it. It may confirm (become
  stored and turn the light on) or go away. A pending code is an early warning, not a confirmed fault.
- **Stored or confirmed** (Mode 03): the fault was seen on enough drives to be confirmed. For emissions
  faults this usually turns the check-engine light (MIL) on.
- **Permanent** (Mode 0A, on newer cars): a copy of a confirmed emissions fault that a scan tool or a
  battery disconnect can't erase. The car erases it only after the monitor for that system runs again and
  passes. Some cars need more than one passing drive.
- The same code can appear in several kinds at once (for example stored, pending and permanent). It is one
  fault; treat it as one finding.

## The warning light

- MIL on means the computer has confirmed a fault right now. MIL off with codes present is possible:
  pending codes don't light it, and after a reset a permanent code stays with the light off.
- Distance driven with the MIL on (PID 21) shows how long the light has been on since the last reset.

## Readiness monitors (self-tests)

- The car tests its emissions systems while it drives. Each test is a monitor: catalyst, evaporative
  system (EVAP), oxygen sensors, oxygen sensor heaters, EGR, secondary air, and on some cars others.
- Misfire, fuel system and comprehensive components are continuous monitors: they run all the time and are
  normally complete. The rest are non-continuous: each needs particular driving conditions (warm engine,
  steady cruising, a cold start after a long rest for EVAP) and can take several days of normal driving.
- "Incomplete" or "not ready" means the test hasn't finished since the last reset. It is not a failure.
  But an incomplete monitor can't vouch for its system either: a fault there may not have been detected yet.
- "Not supported" means the car doesn't have that monitor. That's normal.
- For comparison, US emissions inspections accept at most one unfinished monitor on model year 2001 and
  newer cars (two on 1996 to 2000). Several unfinished monitors on a car for sale usually means a recent
  reset.

## Since-cleared counters and what a reset proves

- Distance since codes cleared (PID 31), warm-ups since codes cleared (PID 30) and time since codes cleared
  (PID 4E) all restart from zero when the fault memory is reset. A warm-up is a drive long enough for the
  engine to start cold and reach normal operating temperature.
- Low counters (for example a few km or a few warm-ups) mean the memory was reset recently. That happens
  when someone clears codes with a scan tool, and also when the battery is disconnected or replaced, or a
  module is reprogrammed. The counters alone can't tell these apart.
- High counters can saturate: warm-ups stop at 255, distance at 65,535 km. A saturated value means "at
  least this much", which is reassuring.
- What a recent reset does not prove: that anyone did anything wrong, or that a fault exists.
- What it does mean: stored codes and failed self-tests from before the reset are gone, so the scan shows
  less history than usual. The fair next step is a re-scan after the car has been driven enough for the
  monitors to finish (typically a mix of city and highway driving over a few days).

## Combinations that change the reading

- **Recent reset plus a permanent code:** the fault was there before the reset and the system hasn't passed
  its re-test since. The fault was very likely not repaired. This is the strongest evidence in a scan.
- **Recent reset plus incomplete monitors and no codes:** not a clean bill of health. Nothing is known yet
  about the systems whose monitors are incomplete.
- **Pending code after a reset:** the fault is already coming back after only a short drive.
- **Long time since reset, all monitors complete, no codes:** the best result a scan can give.
- **Permanent code with no stored code and the MIL off:** the light is off, but the computer still
  remembers a fault it hasn't re-tested yet.
