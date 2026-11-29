// A camera photo shrunk and re-encoded as JPEG before upload (issue #46). Re-encoding also drops the metadata
// a camera writes into the file, such as where it was taken.
const MAX_SIDE = 1600;

/** The size to draw at: the longer side at most `max`, never enlarged. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Base64 without the data: prefix, as the photos API takes it. */
export async function shrinkPhoto(file: Blob): Promise<string> {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    Object.assign(canvas, fitWithin(image.width, image.height));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d canvas");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  } finally {
    image.close();
  }
}
