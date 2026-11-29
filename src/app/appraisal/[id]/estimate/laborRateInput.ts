// Reads a typed labor rate, within what PUT selection accepts (above 0, at most 1000). Pure.
export function parseLaborRate(text: string): number | null {
  const cleaned = text.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const rate = Number(cleaned);
  return rate > 0 && rate <= 1000 ? rate : null;
}
