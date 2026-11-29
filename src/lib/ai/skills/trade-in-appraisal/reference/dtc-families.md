# Trouble-code families

<!-- One section per family. The loader (src/lib/ai/skills/load.ts) sends only the sections for the codes in
     the scan, plus "reading-codes" whenever there is any code. Each section heading must be "## <id>: <title>"
     with an id from FAMILIES in load.ts; a test checks every kb/dtc.json code maps to a section here.
     Causes listed per family match kb/dtc.json commonCauses; keep them in step when either changes.
     Code structure and the generic/manufacturer split: SAE J2012 (diagnostic trouble code definitions).
     Rule-of-thumb labour bands below are starting points for an independent shop, not book times; they are
     not from a published labour guide. Adjust for engine layout and access. -->

## reading-codes: Reading a trouble code

- Letter: P powertrain, C chassis, B body, U network. Second character 0 means a generic code with an
  SAE-defined meaning; 1 (and some 2 and 3 ranges) means manufacturer-specific, whose meaning varies by make.
  For a manufacturer-specific code with no knowledge-base entry, describe it cautiously, say the exact
  meaning needs the manufacturer's information, and keep likelihoods low.
- The knowledge-base entry sent with each code is the standard description and the common causes. Use it
  as the starting list, then rank for this vehicle; add a cause it doesn't list only when the evidence
  supports it.
- "Bank 1" is the side of the engine with cylinder 1; four-cylinder engines have only bank 1. "Sensor 1" is
  upstream (before the catalytic converter), "Sensor 2" downstream.
- A "circuit" code (high, low, open) points at a sensor, its wiring or its connector first; a
  "performance" or "range" code means the signal is plausible but wrong, which points wider.
- Diagnosis time is real labour. When the cause isn't clear, the first cause's confirmation is usually a
  diagnostic step of about 0.5 to 1.5 hours.

## catalyst-o2: Catalytic converter and oxygen sensors (P0420, P0430, P013x to P016x)

- P0420 and P0430 mean the computer compared the oxygen sensors before and after the converter and the
  converter isn't storing and releasing oxygen as well as it should. The usual causes, roughly in this
  order on a high-mileage car: a worn converter; a lazy or failing downstream O2 sensor; an exhaust leak
  ahead of the downstream sensor letting in outside air; and a converter damaged by past misfires or oil or
  coolant burning, in which case the root cause needs fixing first or a new converter fails too.
- Confirm by: checking for exhaust leaks (listen, smoke test); comparing upstream and downstream O2 sensor
  activity on a scan tool with the engine warm (a healthy converter gives a steady downstream signal);
  checking fuel trims and misfire counters to rule out an engine problem; a temperature check across the
  converter.
- O2 sensor codes: circuit and heater codes (P0135, P0141) are usually the sensor or its wiring or fuse;
  low voltage or slow response on sensor 1 can be an aging sensor or an exhaust leak.
- Labour bands: O2 sensor 0.3 to 1.0 h; catalytic converter 1.0 to 3.0 h (more if it is part of the
  exhaust manifold).
- Urgency: usually "monitor". Driveable "yes" unless it's flashing a misfire or smells strongly of sulfur
  or heat. A converter is one of the more expensive emissions repairs, and many regions fail an emissions
  test with this code present.

## misfire: Misfires (P0300 to P0312)

- P030x (x = cylinder number) is a misfire on one cylinder; P0300 is random or multiple cylinders. P0300
  together with one P030x usually points at that cylinder.
- One cylinder: ignition coil, spark plug, fuel injector, then mechanical causes (low compression, valve
  problems). Swap the coil with a neighbour's: if the misfire moves, it's the coil.
- Random or several cylinders: something shared, such as worn plugs overall, a vacuum leak, low fuel
  pressure, a dirty mass air flow sensor, or on some direct-injection engines intake valve deposits.
- Freeze frame helps: a misfire under load at mid rpm leans toward ignition (coil or plug); at idle or with
  lean fuel trims, toward vacuum or fuel.
- Confirm by: reading misfire counters per cylinder; coil swap test; inspecting plugs; injector balance or
  noid light test; compression or leak-down test if the ignition and fuel checks pass.
- Labour bands: plugs 0.5 to 1.5 h on most 4-cylinder engines, more on V6 and V8 rear banks; one
  coil-on-plug coil 0.2 to 0.5 h; injector 1.0 to 3.0 h.
- Urgency: "safety" if the light flashes or the engine shakes, because unburned fuel can overheat and
  destroy the catalytic converter and the car can lose power; otherwise "soon". Driveable
  "yes-with-caution" at most while misfiring.

## fuel-air: Fuel trim, air flow and fuel pressure (P0087, P010x, P0171 to P0175)

- Lean codes (P0171 bank 1, P0174 bank 2) mean the computer is adding a lot of fuel to correct too much air
  or too little fuel. Common causes: an unmetered air (vacuum) leak, a dirty or failing mass air flow (MAF)
  sensor, weak fuel delivery (pump, filter, pressure regulator), or clogged injectors.
- Both banks lean together points at something shared (MAF, fuel pressure, a central vacuum leak); one bank
  points at that bank. Lean at idle that improves at higher rpm suggests a vacuum leak; lean everywhere,
  especially under load, suggests fuel delivery or MAF.
- Rich codes (P0172, P0175): leaking injector, MAF reading high, high fuel pressure.
- P0087 low fuel rail pressure: pump, filter, pressure sensor.
- Confirm by: reading short- and long-term fuel trims at idle and at about 2,500 rpm; smoke testing the
  intake; checking MAF readings against expected values; a fuel pressure and volume test.
- Labour bands: smoke test and hose repair 0.5 to 1.5 h; MAF clean or replace 0.2 to 0.5 h; fuel pump
  1.0 to 3.0 h (more if the tank has to come out).
- Urgency: usually "soon". A long-running lean condition can cause misfires and overheat the converter.

## evap: Evaporative emissions (P0440 to P0459)

- The EVAP system traps fuel vapour from the tank. Leak codes run from large (P0455) through small (P0442)
  to very small (P0456). Common causes: a loose, missing or worn fuel cap seal; a cracked EVAP hose; a
  stuck purge or vent valve; a cracked charcoal canister.
- Purge flow (P0441) and vent circuit (P0446) codes point at those valves or their wiring.
- Confirm by: checking the fuel cap and its seal first (cheap and common); a smoke test of the EVAP
  system; commanding the purge and vent valves with a scan tool.
- Labour bands: fuel cap 0.0 to 0.1 h; smoke test 0.5 to 1.0 h; purge or vent valve 0.3 to 1.5 h;
  canister 1.0 to 2.0 h.
- Urgency: "monitor" or "cosmetic". Driveable "yes". It matters mostly for emissions inspections and a
  possible fuel smell.

## cooling: Coolant temperature and thermostat (P0115 to P0119, P0125 to P0128)

- P0128 means the engine took too long to reach its regulating temperature. The classic cause is a
  thermostat stuck open; also a faulty coolant temperature (ECT) sensor or low coolant. Cold weather and
  long idling make it more likely to set.
- P0117 and P0118 are ECT sensor circuit low or high: the sensor or its wiring.
- Live data helps: a warm engine reading well below normal operating temperature (roughly 85 to 105 °C on
  most cars) after a long drive supports a stuck-open thermostat.
- Confirm by: watching coolant temperature during a warm-up drive; comparing the ECT reading with an
  infrared thermometer at the thermostat housing; checking the coolant level and for leaks.
- Labour bands: thermostat 1.0 to 2.5 h; ECT sensor 0.3 to 1.0 h.
- Urgency: usually "monitor" for P0128 (poor heater output, more fuel use); "soon" for sensor circuit
  codes because the engine may run poorly. If coolant is low, find the leak.

## egr-air: EGR and secondary air (P0400 to P0419)

- P0401 insufficient EGR flow: clogged EGR passages or a stuck EGR valve. P0411 secondary air: air pump,
  check valve or hoses.
- Confirm by: commanding the EGR valve and watching rpm or MAP change; inspecting passages; testing the
  secondary air pump and check valve.
- Labour bands: EGR valve or passage cleaning 1.0 to 3.0 h; secondary air pump or valve 1.0 to 2.5 h.
- Urgency: "monitor". Can cause pinging under load (EGR) and emissions test failures.

## engine-sensors: Timing, cam and crank, and other engine sensors (P0010 to P0025, P011x, P012x, P0325 to P0349, P0500 to P0503)

- Cam timing codes (P0010, P0011, P0016): low or dirty engine oil, a sticking VVT solenoid, or a stretched
  timing chain. Check the oil level and condition first; a stretched chain is a major repair.
- Crank or cam sensor circuit (P0335, P0340): the sensor, its wiring, or the reluctor ring. A failing crank
  sensor can stall the engine or stop it starting.
- Throttle position (P0121), intake air temperature (P0113), knock sensor (P0325), vehicle speed (P0500):
  usually the sensor or its wiring; a speed sensor fault can affect shifting and speedometer.
- Confirm by: checking oil level and condition; reading cam/crank correlation values; testing the sensor
  signal and wiring; for timing, a chain stretch check per the manufacturer's procedure.
- Labour bands: VVT solenoid 0.5 to 1.5 h; cam or crank sensor 0.3 to 1.5 h; timing chain 4 to 10 h.
- Urgency: crank sensor "safety" (stalling); timing and cam codes "soon"; most other sensors "soon" or
  "monitor".

## idle: Idle control (P0505 to P0507)

- Idle too low or high, or the idle control isn't responding: a dirty throttle body, a vacuum leak, or the
  idle air control valve on older cars.
- Confirm by: inspecting and cleaning the throttle body; smoke testing for vacuum leaks; running the idle
  relearn procedure afterwards.
- Labour bands: throttle body cleaning and relearn 0.5 to 1.0 h.
- Urgency: "monitor".

## charging: Battery and charging voltage (P0560 to P0563)

- P0562 system voltage low: alternator not charging, a weak battery, or a poor connection or ground. P0563
  high: voltage regulator or alternator overcharging.
- Live data matters: with the engine running, about 13.5 to 14.8 V is normal charging. About 12 V while
  running means the alternator isn't charging and the car is living on the battery. Engine off, a healthy
  charged battery reads about 12.4 to 12.7 V.
- Confirm by: measuring battery and charging voltage at the battery; a battery load or conductance test;
  checking the belt and alternator output; voltage-drop testing the main cables and grounds.
- Labour bands: battery 0.3 to 0.8 h; alternator 0.8 to 2.5 h; cable or ground repair 0.3 to 1.0 h.
- Urgency: "soon" if running voltage is low (the car can stall when the battery runs down); driveable
  "yes-with-caution". A battery replacement also resets the fault memory, which is worth saying neutrally.

## computer: Control module faults (P0600 to P0619)

- P0606 processor fault: often a power or ground problem to the module first, sometimes the module itself.
  Check for related voltage codes and software updates.
- Confirm by: checking module powers and grounds; checking for related voltage codes; checking for a
  software update with the manufacturer's tool.
- Labour bands: diagnosis 1.0 to 2.0 h; module replacement and programming 1.0 to 3.0 h.
- Urgency: "soon".

## transmission: Transmission (P0700 to P0999)

- P0700 is a flag, not a diagnosis: it means the transmission control module (TCM) has its own codes. Say
  plainly that the TCM must be scanned with a tool that reads it, and don't guess the internal fault.
- P0715 input speed sensor, P0740 and P0741 torque converter clutch: sensor, solenoid, wiring, fluid
  condition, or the converter.
- Confirm by: reading the TCM codes; checking fluid level and condition (burnt smell, debris); a road test
  for slipping, flare or harsh shifts; testing the named sensor or solenoid circuit.
- Labour bands: TCM scan and diagnosis 0.5 to 1.5 h; fluid service 0.5 to 1.5 h; sensor or solenoid 1.0 to
  4.0 h. Internal repairs vary widely; say so instead of guessing.
- Urgency: "soon". Transmission repairs are among the most expensive, so "verify before buying" matters.

## network: Network communication (U-codes)

- U-codes mean modules lost contact with each other on the vehicle network. U0100 lost communication with
  the engine computer (ECM/PCM); U0101 with the TCM; U0121 with the ABS module.
- Common causes: wiring or connector problems (corrosion, damage, water), loss of power or ground to the
  silent module, a low battery during cranking, and less often the module itself.
- Confirm by: checking battery voltage and the module's fuses, powers and grounds; checking network
  wiring resistance; checking which modules respond on a full-system scan.
- Labour bands: diagnosis 1.0 to 2.5 h; connector or wiring repair 0.5 to 3.0 h.
- Urgency: U0100 "safety" if the engine stalls or won't start, otherwise "soon"; ABS communication loss
  can disable anti-lock braking and stability control.
