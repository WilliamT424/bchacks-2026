"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, Loading, PageShell, Panel, primaryButton } from "@/components/ui";
import { UnsavedScanOffer } from "@/components/UnsavedScanOffer";

type Scenario = { id: string; title: string; description: string; hero: boolean; vehicleLabel: string };

export default function ConnectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [demo, setDemo] = useState<{ notice: string; scenarios: Scenario[] } | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<{ notice: string; scenarios: Scenario[] }>("/demo/scenarios")
      .then(setDemo)
      .catch((err) => setError(asFailure(err)));
  }, []);

  useEffect(load, [load]);

  return (
    <PageShell eyebrow="VEHICLE CONNECTION" title="CONNECT VEHICLE" back={{ href: "/", label: "HOME" }}>
      <UnsavedScanOffer appraisalId={id} onUploaded={() => router.push(`/appraisal/${id}/findings`)} />
      <Panel title="Bluetooth adapter">
        <p className="text-sm leading-6 text-[var(--text-muted)]">
          The OBD port is under the dashboard, left of the steering column. Turn the ignition on; engine running is best.
        </p>
        <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
          No need to pair it in the phone&apos;s settings. Some adapters are listed as &ldquo;Dongle&rdquo; and a number.
        </p>
        <Link href={`/appraisal/${id}/scan?adapter=bluetooth`} className={`${primaryButton} mt-4 w-full`}>
          CONNECT ADAPTER
        </Link>
      </Panel>

      <section>
        <h2 className="font-display text-xl font-bold">Use a demo car</h2>
        {error && (
          <div className="mt-3">
            <ErrorState error={error} onRetry={load} />
          </div>
        )}
        {!demo && !error && <Loading label="LOADING DEMO CARS..." />}
        {demo && (
          <>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{demo.notice}</p>
            <ul className="mt-4 space-y-3">
              {demo.scenarios.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/appraisal/${id}/scan?demo=${s.id}`}
                    className={`block border bg-[var(--surface)] p-4 transition-colors hover:bg-[var(--surface-2)] ${s.hero ? "border-[var(--peach)]" : "border-[var(--border)]"}`}
                  >
                    {s.hero && <span className="font-silkscreen text-xs text-[var(--peach)]">LOOKS PERFECT… OR IS IT?</span>}
                    <span className="block font-display text-lg font-bold">{s.vehicleLabel}</span>
                    <span className="mt-1 block font-mono-code text-xs text-[var(--text-muted)]">{s.title.toUpperCase()}</span>
                    <span className="mt-2 block text-sm leading-6 text-[var(--text-muted)]">{s.description}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </PageShell>
  );
}
