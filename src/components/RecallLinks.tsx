// Recall notices whose text mentions something a code read from this car is about (issue #173).
import type { Recall } from "@/lib/enrich/types";
import { linkRecallsToCodes } from "@/lib/rules/recallLinks";
import { CodeChip, Panel, Row, Rows } from "./ui";

export const recallAnchor = (campaignNumber: string) => `recall-${campaignNumber}`;
export const codeAnchor = (code: string) => `code-${code}`;

// An empty list has no source of its own: it can be NHTSA's answer or the demo data.
function sourceName(recalls: Recall[]): string {
  if (recalls.some((r) => r.source === "fixture")) return "demo data";
  return recalls.length ? "NHTSA (US)" : "the recall lookup";
}

/** "Source: NHTSA (US). Checked Nov 29, 2026, 9:12 a.m." */
export function recallLookupText(recalls: Recall[], checkedAt: string | null, locale?: string): string {
  const checked = checkedAt
    ? `Checked ${new Date(checkedAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })}.`
    : "Lookup time not recorded.";
  return `Source: ${sourceName(recalls)}. ${checked}`;
}

const link = "font-medium text-accent underline underline-offset-2";

export function RecallLinks({
  recalls,
  codes,
  checkedAt,
}: {
  recalls: Recall[] | null;
  codes: Array<{ code: string }>;
  checkedAt: string | null;
}) {
  // With no codes there is nothing to compare, and with no list the Recalls panel says why.
  if (!recalls?.length || !codes.length) return null;
  const links = linkRecallsToCodes(
    recalls,
    codes.map((c) => c.code),
  );
  return (
    <Panel
      title="Recalls and codes"
      flush={links.length > 0}
      note={
        <>
          A match means the recall notice mentions what a code is about. It does not mean the recall caused the code, or that
          its repair would clear it. A dealer or the manufacturer can confirm whether it applies to this VIN.{" "}
          {recallLookupText(recalls, checkedAt)}
        </>
      }
    >
      {links.length === 0 ? (
        <p className="text-muted">No supported link found between these recalls and the codes read. That doesn&apos;t rule one out.</p>
      ) : (
        <Rows>
          {links.map((match) => (
            <Row
              key={`${match.campaignNumber}-${match.code}`}
              label={<CodeChip code={match.code} />}
              detail={
                <>
                  <span className="mt-1.5 block text-fg">
                    The notice mentions “{match.mentions}”: “{match.quote}”
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-x-4">
                    <a className={link} href={`#${recallAnchor(match.campaignNumber)}`}>
                      Recall {match.campaignNumber}
                    </a>
                    <a className={link} href={`#${codeAnchor(match.code)}`}>
                      Code {match.code}
                    </a>
                  </span>
                </>
              }
            />
          ))}
        </Rows>
      )}
    </Panel>
  );
}
