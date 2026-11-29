"use client";

import Link from "next/link";
import { PageShell, primaryButton, secondaryButton } from "@/components/ui";

export default function ScreenError({ reset }: { reset: () => void }) {
  return (
    <PageShell title="Something went wrong">
      <div role="alert" className="rounded-lg bg-surface p-4">
        <p className="text-[17px]">This screen stopped working. Your saved appraisals are not affected.</p>
        <button type="button" onClick={reset} className={`${primaryButton} mt-4 w-full`}>
          Try again
        </button>
        <Link href="/" className={`${secondaryButton} mt-3 w-full`}>
          Go home
        </Link>
      </div>
    </PageShell>
  );
}
