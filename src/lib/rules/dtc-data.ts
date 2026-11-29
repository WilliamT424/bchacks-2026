// DTC knowledge base — fixture data for the demo only.
// Costs and part numbers are illustrative placeholders, not real quotes or catalog data.

export interface DtcData {
  code: string;
  name: string;
  severity: 'low' | 'medium' | 'high';
  summary: string;
  commonCauses: string[];
  typicalFixes: string[];
  estimatedCostRangeUsd: { min: number; max: number };
  parts: { name: string; partNumber: string }[];
  laborMinutes: number;
}

export const DTC_DATA: Record<string, DtcData> = {
  P0420: {
    code: 'P0420',
    name: 'Catalyst System Efficiency Below Threshold (Bank 1)',
    severity: 'medium',
    summary:
      'The catalytic converter on bank 1 is not converting exhaust gases as efficiently as expected.',
    commonCauses: [
      'Worn or failed catalytic converter',
      'Faulty upstream or downstream oxygen sensor',
      'Exhaust leak before the converter',
    ],
    typicalFixes: [
      'Inspect O2 sensors and replace if out of range',
      'Check for exhaust leaks around manifolds and gaskets',
      'Replace catalytic converter if efficiency remains low',
    ],
    estimatedCostRangeUsd: { min: 400, max: 1500 },
    parts: [
      { name: 'Catalytic converter (Bank 1)', partNumber: 'FIXTURE-P0420-CC' },
      { name: 'Oxygen sensor', partNumber: 'FIXTURE-O2-GENERIC' },
    ],
    laborMinutes: 90,
  },

  P0300: {
    code: 'P0300',
    name: 'Random/Unspecified Engine Misfire Detected',
    severity: 'high',
    summary:
      'The engine control unit detected misfires on one or more cylinders without pinning down which.',
    commonCauses: [
      'Worn spark plugs or failing ignition coil',
      'Vacuum leak or intake gasket issue',
      'Low fuel pressure or clogged injectors',
    ],
    typicalFixes: [
      'Inspect and replace spark plugs and coils as needed',
      'Smoke-test for vacuum leaks at the intake manifold',
      'Run a compression test to rule out cylinder issues',
    ],
    estimatedCostRangeUsd: { min: 150, max: 900 },
    parts: [
      { name: 'Spark plug set', partNumber: 'FIXTURE-PLUGS-SET' },
      { name: 'Ignition coil', partNumber: 'FIXTURE-COIL-GENERIC' },
    ],
    laborMinutes: 90,
  },

  P0171: {
    code: 'P0171',
    name: 'System Too Lean (Bank 1)',
    severity: 'medium',
    summary: 'The engine is running with too much air or not enough fuel on bank 1.',
    commonCauses: [
      'Vacuum leak after the mass airflow sensor',
      'Dirty or failing MAF sensor',
      'Failing oxygen sensor giving a false lean reading',
    ],
    typicalFixes: [
      'Smoke-test for vacuum leaks and repair seals',
      'Clean or replace the MAF sensor',
      'Verify O2 sensor readings before replacing it',
    ],
    estimatedCostRangeUsd: { min: 100, max: 600 },
    parts: [
      { name: 'MAF sensor', partNumber: 'FIXTURE-MAF-GENERIC' },
      { name: 'Intake manifold gasket set', partNumber: 'FIXTURE-GASKET-SET' },
    ],
    laborMinutes: 75,
  },

  P0455: {
    code: 'P0455',
    name: 'Evaporative Emission Control System Leak Detected (Large)',
    severity: 'low',
    summary:
      'The fuel system is not holding pressure, usually a large leak in the evaporative emissions circuit.',
    commonCauses: [
      'Loose or missing gas cap',
      'Cracked EVAP hose or canister purge valve fault',
      'Charcoal canister seal failure',
    ],
    typicalFixes: [
      'Tighten or replace the fuel cap first',
      'Smoke-test the EVAP system for leaks',
      'Replace purge valve or hoses as found faulty',
    ],
    estimatedCostRangeUsd: { min: 20, max: 450 },
    parts: [
      { name: 'Fuel cap', partNumber: 'FIXTURE-CAP-GENERIC' },
      { name: 'EVAP purge valve', partNumber: 'FIXTURE-PURGE-VALVE' },
    ],
    laborMinutes: 60,
  },

  P0456: {
    code: 'P0456',
    name: 'Evaporative Emission Control System Leak Detected (Small)',
    severity: 'low',
    summary: 'A small leak was found in the evaporative emissions system during a self-test.',
    commonCauses: [
      'Worn fuel cap seal',
      'Small crack in an EVAP hose or fitting',
      'Leaking purge control valve',
    ],
    typicalFixes: [
      'Replace the fuel cap and retest',
      'Smoke-test the EVAP system to locate the leak',
      'Replace hoses or valves found leaking',
    ],
    estimatedCostRangeUsd: { min: 30, max: 400 },
    parts: [
      { name: 'Fuel cap', partNumber: 'FIXTURE-CAP-GENERIC' },
      { name: 'EVAP hose kit', partNumber: 'FIXTURE-EVAP-HOSE-KIT' },
    ],
    laborMinutes: 60,
  },

  P0128: {
    code: 'P0128',
    name: 'Coolant Thermostat Closed Longer Than Expected',
    severity: 'low',
    summary: 'Engine coolant is taking longer than expected to reach operating temperature.',
    commonCauses: [
      'Thermostat stuck open or partially open',
      'Low coolant level allowing air in the system',
      'Faulty coolant temperature sensor',
    ],
    typicalFixes: [
      'Replace the thermostat and refill coolant',
      'Bleed air from the cooling system',
      'Verify CTS readings against a scan tool graph',
    ],
    estimatedCostRangeUsd: { min: 80, max: 350 },
    parts: [{ name: 'Thermostat with gasket', partNumber: 'FIXTURE-THERMOSTAT' }],
    laborMinutes: 60,
  },

  P0113: {
    code: 'P0113',
    name: 'Intake Air Temperature Sensor A Circuit High Input',
    severity: 'low',
    summary: 'The intake air temperature sensor is reporting an implausibly high value.',
    commonCauses: [
      'Failed IAT sensor or open circuit',
      'Corroded connector at the sensor',
      'Wiring short to ground',
    ],
    typicalFixes: [
      'Inspect and clean the sensor connector',
      'Check wiring for shorts before replacing parts',
      'Replace the IAT sensor if readings stay out of range',
    ],
    estimatedCostRangeUsd: { min: 50, max: 250 },
    parts: [{ name: 'IAT sensor', partNumber: 'FIXTURE-IAT-SENSOR' }],
    laborMinutes: 45,
  },

  P0121: {
    code: 'P0121',
    name: 'Mass Airflow Sensor A Circuit Intermittent',
    severity: 'medium',
    summary: 'The MAF sensor signal is intermittent or outside its expected range.',
    commonCauses: [
      'Dirty MAF sensor element',
      'Air leak between the MAF and intake manifold',
      'Failing MAF sensor',
    ],
    typicalFixes: [
      'Clean the MAF sensor with dedicated cleaner',
      'Check for intake leaks after the MAF',
      'Replace the MAF sensor if cleaning does not help',
    ],
    estimatedCostRangeUsd: { min: 100, max: 500 },
    parts: [{ name: 'MAF sensor', partNumber: 'FIXTURE-MAF-GENERIC' }],
    laborMinutes: 45,
  },
};
