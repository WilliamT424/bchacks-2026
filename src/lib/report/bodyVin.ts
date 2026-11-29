// Door-jamb VIN check (issue #42): the VIN on the body label (barcode or typed) compared with the VIN the
// car's engine computer reports. A match ties the scan to this car. A mismatch is reported neutrally,
// because a replaced engine computer or a mis-read label can also cause one. Pure and isomorphic.
import { isValidVinFormat, normalizeVin } from "../obd/vin";

export type BodyVinSource = "barcode" | "typed";
export type BodyVinStatus = "match" | "mismatch" | "no_ecu_vin";
export type BodyVinCheck = { status: BodyVinStatus; bodyVin: string; ecuVin: string | null; message: string };

// Door-jamb barcodes (Code 39) on imported cars often carry a leading "I" before the 17 characters.
export function normalizeBodyVin(raw: string): string {
  const vin = normalizeVin(raw).replace(/[^A-Z0-9]/g, "");
  return vin.length === 18 && vin.startsWith("I") ? vin.slice(1) : vin;
}

export function isValidBodyVin(raw: string): boolean {
  return isValidVinFormat(normalizeBodyVin(raw));
}

export function checkBodyVin(bodyVin: string, ecuVin: string | null): BodyVinCheck {
  if (!ecuVin) {
    return {
      status: "no_ecu_vin",
      bodyVin,
      ecuVin: null,
      message: "The car's computer didn't report a VIN, so the door label couldn't be compared with it.",
    };
  }
  if (bodyVin === ecuVin) {
    return { status: "match", bodyVin, ecuVin, message: "The VIN on the door label matches the VIN reported by the car's computer." };
  }
  return {
    status: "mismatch",
    bodyVin,
    ecuVin,
    message:
      "The VIN on the door label is different from the VIN reported by the car's computer. A replaced engine computer or a mis-read label can cause this. Check the VIN on the windshield and the paperwork.",
  };
}
