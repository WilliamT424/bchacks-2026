// Plain-English names for trouble codes and self-tests, for customer copy (PLAN.md §11, §16.7).
// A code is a symptom, not a diagnosis, so these name the system that reported a problem, never a cause.
// Pure: no knowledge-base file is loaded, so the browser bundle stays small.
import type { MonitorName } from "../scan/types";

type Plain = { title: string; area: string };

const AREA = {
  fuelAir: "the fuel and air mixture",
  ignition: "the engine's ignition (misfire)",
  emissions: "the emissions controls",
  catalyst: "the exhaust's catalytic converter system",
  evap: "the fuel vapor (EVAP) system",
  idle: "the idle and speed controls",
  charging: "the charging system",
  computer: "the engine computer and its circuits",
  transmission: "the transmission",
  hybrid: "the hybrid system",
  engine: "the engine or emissions systems",
  maker: "an engine or transmission system (a maker-specific code)",
  cooling: "the cooling system",
  sensors: "the engine's sensors and their circuits",
  body: "the body electronics",
  chassis: "the chassis systems (brakes, steering or suspension)",
  network: "the communication network between the car's computers",
} as const;

// Every code in kb/dtc.json (tests/unit/rules/plain.test.ts checks this). Each title names what the
// car reported, from the generic SAE description, never what caused it.
const BY_CODE: Record<string, Plain> = {
  P0010: { title: "camshaft timing actuator circuit problem, bank 1", area: AREA.sensors },
  P0011: { title: "camshaft timing more advanced than expected, bank 1", area: AREA.sensors },
  P0016: { title: "crankshaft and camshaft position signals do not agree, bank 1", area: AREA.sensors },
  P0087: { title: "fuel pressure lower than expected", area: AREA.fuelAir },
  P0101: { title: "air flow sensor reading out of the expected range", area: AREA.fuelAir },
  P0102: { title: "air flow sensor signal low", area: AREA.fuelAir },
  P0113: { title: "intake air temperature sensor signal high", area: AREA.sensors },
  P0117: { title: "coolant temperature sensor signal low", area: AREA.cooling },
  P0118: { title: "coolant temperature sensor signal high", area: AREA.cooling },
  P0121: { title: "throttle position sensor reading out of the expected range", area: AREA.sensors },
  P0128: { title: "engine warming up more slowly than expected", area: AREA.cooling },
  P0131: { title: "oxygen sensor signal low, bank 1 sensor 1", area: AREA.emissions },
  P0133: { title: "oxygen sensor responding slowly, bank 1 sensor 1", area: AREA.emissions },
  P0135: { title: "oxygen sensor heater circuit problem, bank 1 sensor 1", area: AREA.emissions },
  P0141: { title: "oxygen sensor heater circuit problem, bank 1 sensor 2", area: AREA.emissions },
  P0171: { title: "engine running lean, bank 1 (too much air or too little fuel)", area: AREA.fuelAir },
  P0172: { title: "engine running rich, bank 1 (too much fuel or too little air)", area: AREA.fuelAir },
  P0174: { title: "engine running lean, bank 2 (too much air or too little fuel)", area: AREA.fuelAir },
  P0175: { title: "engine running rich, bank 2 (too much fuel or too little air)", area: AREA.fuelAir },
  P0300: { title: "misfires in more than one cylinder", area: AREA.ignition },
  P0325: { title: "knock sensor circuit problem", area: AREA.sensors },
  P0335: { title: "crankshaft position sensor circuit problem", area: AREA.sensors },
  P0340: { title: "camshaft position sensor circuit problem", area: AREA.sensors },
  P0401: { title: "exhaust gas recirculation (EGR) flow lower than expected", area: AREA.emissions },
  P0411: { title: "secondary air injection flow not as expected", area: AREA.emissions },
  P0420: { title: "catalytic converter efficiency below normal", area: AREA.catalyst },
  P0430: { title: "catalytic converter efficiency below normal, bank 2", area: AREA.catalyst },
  P0440: { title: "fuel vapor system problem", area: AREA.evap },
  P0441: { title: "fuel vapor purge flow not as expected", area: AREA.evap },
  P0442: { title: "small leak in the fuel vapor system", area: AREA.evap },
  P0446: { title: "fuel vapor system vent control circuit problem", area: AREA.evap },
  P0455: { title: "large leak in the fuel vapor system", area: AREA.evap },
  P0456: { title: "very small leak in the fuel vapor system", area: AREA.evap },
  P0500: { title: "vehicle speed sensor problem", area: AREA.sensors },
  P0505: { title: "idle speed control problem", area: AREA.idle },
  P0506: { title: "idle speed lower than expected", area: AREA.idle },
  P0507: { title: "idle speed higher than expected", area: AREA.idle },
  P0562: { title: "system voltage low", area: AREA.charging },
  P0563: { title: "system voltage high", area: AREA.charging },
  P0606: { title: "engine computer processor fault", area: AREA.computer },
  P0700: { title: "transmission control system fault", area: AREA.transmission },
  P0715: { title: "transmission input speed sensor circuit problem", area: AREA.transmission },
  P0740: { title: "torque converter clutch circuit problem", area: AREA.transmission },
  P0741: { title: "torque converter clutch not engaging as expected", area: AREA.transmission },
  U0100: { title: "lost communication with the engine computer", area: AREA.network },
  U0101: { title: "lost communication with the transmission computer", area: AREA.network },
  U0121: { title: "lost communication with the anti-lock brake (ABS) computer", area: AREA.network },
};

// SAE J2012 code groups, used when a code has no entry above.
function areaFor(code: string): string {
  const letter = code[0];
  if (letter === "U") return AREA.network;
  if (letter === "B") return AREA.body;
  if (letter === "C") return AREA.chassis;
  if (code.startsWith("P056")) return AREA.charging;
  if (code.startsWith("P0A")) return AREA.hybrid;
  const group = code.slice(0, 3);
  if (["P00", "P01", "P02"].includes(group)) return AREA.fuelAir;
  if (group === "P03") return AREA.ignition;
  if (group === "P04") return AREA.emissions;
  if (group === "P05") return AREA.idle;
  if (group === "P06") return AREA.computer;
  if (["P07", "P08", "P09"].includes(group)) return AREA.transmission;
  if (code.startsWith("P2")) return AREA.engine;
  return AREA.maker;
}

export function plainForCode(raw: string): Plain {
  const code = raw.trim().toUpperCase();
  const known = BY_CODE[code];
  if (known) return known;
  const misfire = /^P030([1-9])$/.exec(code);
  if (misfire) return { title: `misfire in cylinder ${misfire[1]}`, area: AREA.ignition };
  const area = areaFor(code);
  return { title: `a fault in ${area}`, area };
}

// "catalytic converter efficiency below normal" or, for several codes, "a; b".
export function plainTitles(codes: string[]): string {
  return [...new Set(codes.map((c) => plainForCode(c).title))].join("; ");
}

// Self-test names: `label` for lists and evidence, `phrase` for use inside a sentence.
export const MONITOR_PLAIN: Record<MonitorName, { label: string; phrase: string }> = {
  misfire: { label: "Misfire check", phrase: "misfire check" },
  fuelSystem: { label: "Fuel system", phrase: "fuel system" },
  components: { label: "Engine components", phrase: "engine components" },
  catalyst: { label: "Catalytic converter", phrase: "catalytic converter" },
  heatedCatalyst: { label: "Heated catalytic converter", phrase: "heated catalytic converter" },
  evap: { label: "Fuel vapor (EVAP) system", phrase: "fuel vapor (EVAP) system" },
  secondaryAir: { label: "Secondary air system", phrase: "secondary air system" },
  acRefrigerant: { label: "A/C refrigerant", phrase: "A/C refrigerant" },
  o2Sensor: { label: "Oxygen sensors", phrase: "oxygen sensors" },
  o2Heater: { label: "Oxygen sensor heaters", phrase: "oxygen sensor heaters" },
  egrVvt: { label: "EGR / variable valve timing", phrase: "EGR / variable valve timing" },
  nmhcCatalyst: { label: "Diesel catalyst", phrase: "diesel catalyst" },
  noxScr: { label: "NOx / SCR system", phrase: "NOx / SCR system" },
  boostPressure: { label: "Boost pressure", phrase: "boost pressure" },
  exhaustGasSensor: { label: "Exhaust gas sensor", phrase: "exhaust gas sensor" },
  pmFilter: { label: "Particulate filter", phrase: "particulate filter" },
};
