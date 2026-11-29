"use client";

import { PageShell, primaryButton } from "@/components/ui";
import { errorEntry } from "@/lib/errors/catalog";

export default function ReportError({ reset }: { reset: () => void }) {
  return (
    <PageShell eyebrow="TRADE-IN TRUTH" title="Report unavailable" light>
      <p role="alert" className="text-lg font-semibold">
        {errorEntry("internal_error").message}
      </p>
      <button type="button" onClick={reset} className={primaryButton}>
        TRY AGAIN
      </button>
    </PageShell>
  );
}
