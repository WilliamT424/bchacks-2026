// Reads the door-jamb VIN barcode out of a photo (issue #42), with the browser's BarcodeDetector (Chrome on
// Android). Where there is none, the VIN is typed instead.
import { isValidBodyVin, normalizeBodyVin } from "@/lib/report/bodyVin";

type Detector = { detect(image: ImageBitmap): Promise<Array<{ rawValue: string }>> };
type DetectorClass = new () => Detector;

const detectorClass = () => (globalThis as { BarcodeDetector?: DetectorClass }).BarcodeDetector;

export const canReadBarcodes = () => detectorClass() !== undefined;

/** The first value that is a VIN. A door label can carry other barcodes next to it. */
export function pickVin(values: string[]): string | null {
  const found = values.find(isValidBodyVin);
  return found === undefined ? null : normalizeBodyVin(found);
}

export async function vinFromPhoto(file: Blob): Promise<string | null> {
  const Detector = detectorClass();
  if (!Detector) return null;
  const image = await createImageBitmap(file);
  try {
    const codes = await new Detector().detect(image);
    return pickVin(codes.map((code) => code.rawValue));
  } finally {
    image.close();
  }
}
