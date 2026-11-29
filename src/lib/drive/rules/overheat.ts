import type { DriveFinding, DriveRecording } from "../types";

export function checkOverheat(recording: DriveRecording): DriveFinding | null {
  const temps = recording.samples.filter(s => s.coolantC !== undefined);
  
  if (temps.length === 0) return null;
  
  const max = Math.max(...temps.map(s => s.coolantC));
  
  if (max < 110) return null;
  
  const at = temps.find(s => s.coolantC === max)!;
  const minutes = Math.round((at.t - recording.samples[0].t) / 60000);
  
  return {
    id: "DRIVE-OVERHEAT",
    severity: "high",
    title: "Engine ran hot",
    detail: `The coolant reached ${max} °C, ${minutes} minutes into the drive. Above 110 °C risks engine damage.`,
    likelyCause: "Often low coolant, a failing water pump, a stuck thermostat or a blocked radiator.",
    evidence: [{ label: "Highest coolant temperature", value: `${max} °C` }],
  };
}

