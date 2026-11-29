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
  body: "the body electronics",
  chassis: "the chassis systems (brakes, steering or suspension)",
  network: "the communication network between the car's computers",
} as const;

// Codes the demo scenarios and the most common trade-in faults use.
const BY_CODE: Record<string, Plain> = {
  P0128: { title: "engine warming up more slowly than expected", area: AREA.cooling },
  P0171: { title: "engine running lean, bank 1 (too much air or too little fuel)", area: AREA.fuelAir },
  P0174: { title: "engine running lean, bank 2 (too much air or too little fuel)", area: AREA.fuelAir },
  P0300: { title: "misfires in more than one cylinder", area: AREA.ignition },
  P0420: { title: "catalytic converter efficiency below normal", area: AREA.catalyst },
  P0430: { title: "catalytic converter efficiency below normal, bank 2", area: AREA.catalyst },
  P0442: { title: "small leak in the fuel vapor system", area: AREA.evap },
  P0455: { title: "large leak in the fuel vapor system", area: AREA.evap },
  P0456: { title: "very small leak in the fuel vapor system", area: AREA.evap },
  P0562: { title: "system voltage low", area: AREA.charging },
  P0700: { title: "transmission control system fault", area: AREA.transmission },
  U0100: { title: "lost communication with the engine computer", area: AREA.network },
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
