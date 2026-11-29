export type ReferenceCode = { code: string; title: string; description: string };

/** Entries whose code or wording contains every word typed. An empty search keeps them all. */
export function matchingCodes(codes: ReferenceCode[], query: string): ReferenceCode[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return codes.filter(({ code, title, description }) => {
    const text = `${code} ${title} ${description}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
