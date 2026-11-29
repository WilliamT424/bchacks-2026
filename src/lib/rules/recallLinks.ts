// Cross-references between recall notices and the codes read (issue #173). A link is made only when the notice's
// own text names a code, or uses the same specific term as that code's SAE J2012 group. It is a shared mention,
// never a claim that the recall caused, explains or fixes the code. The list of terms is short on purpose: a word
// that recall notices use for unrelated things (such as "overheat" for wiring) does not belong here.

type Topic = { codes: RegExp; term: RegExp };

const TOPICS: Topic[] = [
  { codes: /^P03(0\d|1[0-2])$/, term: /\bmisfir(e|es|ed|ing)\b/i },
  { codes: /^P04(2\d|3[0-4])$/, term: /\bcatalytic converters?\b/i },
  { codes: /^P04(4\d|5\d|96)$/, term: /\bevaporative emissions?\b|\bEVAP\b/i },
  { codes: /^P01([3-5]\d|6[0-7])$/, term: /\boxygen sensors?\b/i },
  { codes: /^P033[5-9]$/, term: /\bcrankshaft position sensors?\b/i },
  { codes: /^P034\d$/, term: /\bcamshaft position sensors?\b/i },
  { codes: /^P011[5-9]$/, term: /\bcoolant temperature sensors?\b/i },
  { codes: /^P0217$/, term: /\bengine(\s+(may|can|could|might))?\s+overheat(s|ed|ing)?\b/i },
];

export type RecallText = { campaignNumber: string; component: string; summary: string; consequence: string };

export type RecallLink = {
  campaignNumber: string;
  code: string;
  // The words the notice and the code share, as the notice writes them.
  mentions: string;
  // The sentence of the notice that holds them.
  quote: string;
};

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);

function mentionIn(recall: RecallText, code: string): { mentions: string; quote: string } | null {
  const text = [recall.summary, recall.consequence, recall.component].flatMap(sentences);
  const terms = [new RegExp(`\\b${code}\\b`, "i"), ...TOPICS.filter((t) => t.codes.test(code)).map((t) => t.term)];
  for (const term of terms) {
    for (const quote of text) {
      const found = quote.match(term);
      if (found) return { mentions: found[0], quote };
    }
  }
  return null;
}

/** One link per recall and code, in recall order. A code stored in several memories or modules counts once. */
export function linkRecallsToCodes(recalls: RecallText[], codes: string[]): RecallLink[] {
  const unique = [...new Set(codes.map((c) => c.toUpperCase()))].filter((c) => /^[PBCU][0-9A-F]{4}$/.test(c));
  return recalls.flatMap((recall) =>
    unique.flatMap((code) => {
      const mention = mentionIn(recall, code);
      return mention ? [{ campaignNumber: recall.campaignNumber, code, ...mention }] : [];
    }),
  );
}
