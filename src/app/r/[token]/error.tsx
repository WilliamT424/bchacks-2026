"use client";

import { ApiFailure } from "@/components/api";
import { ErrorState, PageShell } from "@/components/ui";
import { APP_NAME } from "@/lib/brand";
import { errorEntry } from "@/lib/errors/catalog";

export default function ReportError({ reset }: { reset: () => void }) {
  const { message } = errorEntry("internal_error");
  return (
    <PageShell title="Report unavailable" subtitle={APP_NAME}>
      <ErrorState error={new ApiFailure(message, "internal_error", null)} onRetry={reset} />
    </PageShell>
  );
}
