// What each trouble-code status means, in plain words (issue #167). A status is how the car's computer is
// reporting a code, not how sure anyone is about the cause. Pure copy, shared by every view that shows a status.
import type { DtcKind } from "../scan/types";

export const CODE_STATUS: Record<DtcKind, { label: string; meaning: string }> = {
  stored: {
    label: "Stored",
    meaning: "Also called confirmed: the car's own checks have logged this fault code.",
  },
  pending: {
    label: "Pending",
    meaning: "The car has noticed a possible fault but has not confirmed it. More driving may confirm it or drop it.",
  },
  permanent: {
    label: "Permanent",
    meaning:
      "An emissions-related code that a scan tool can't erase. It can stay after a repair, until the car's own checks run and pass.",
  },
};

export const CODE_STATUS_CAVEAT =
  "No status on its own shows what caused a code, which part has failed, or what anyone intended.";

/** The wording of the status key, so the French report can pass its own. */
export type CodeStatusCopy = { statuses: typeof CODE_STATUS; title: string; caveat: string };
export const CODE_STATUS_COPY: CodeStatusCopy = { statuses: CODE_STATUS, title: "What the statuses mean", caveat: CODE_STATUS_CAVEAT };

/** The statuses actually reported, once each, in a fixed order. Nothing is added for a status the car didn't give. */
export function reportedStatuses(kinds: Iterable<DtcKind>): DtcKind[] {
  const seen = new Set(kinds);
  return (Object.keys(CODE_STATUS) as DtcKind[]).filter((kind) => seen.has(kind));
}
