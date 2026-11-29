"use client";

import { Bluetooth } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, Loading, PageShell, Panel, primaryButton, Row, Rows } from "@/components/ui";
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
    <PageShell steps={{ appraisalId: id, current: "scan" }} title="Connect the car" back={{ href: "/", label: "Home" }}>
      <UnsavedScanOffer appraisalId={id} onUploaded={() => router.push(`/appraisal/${id}/findings`)} />
      <Panel title="Bluetooth adapter">
        <div className="flex gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-surface-2 text-info">
            <Bluetooth size={22} aria-hidden />
          </span>
          <div className="space-y-2 text-[15px] leading-6 text-muted">
            <p>The OBD port is under the dashboard, left of the steering column. Turn the ignition on; engine running is best.</p>
            <p>No need to pair it in the phone&apos;s settings. Some adapters are listed as &ldquo;Dongle&rdquo; and a number.</p>
          </div>
        </div>
        <Link href={`/appraisal/${id}/scan?adapter=bluetooth`} className={`${primaryButton} mt-4 w-full`}>
          Connect adapter
        </Link>
      </Panel>

      {error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !demo ? (
        <Loading label="Loading demo cars…" />
      ) : (
        <Panel title="Use a demo car" note={demo.notice} flush>
          <Rows>
            {demo.scenarios.map((s) => (
              <Row
                key={s.id}
                href={`/appraisal/${id}/scan?demo=${s.id}`}
                label={
                  <>
                    {s.hero && <span className="font-silkscreen mb-1 block text-[11px] text-peach">LOOKS PERFECT… OR IS IT?</span>}
                    <span className="font-semibold">{s.vehicleLabel}</span>
                    <span className="mt-0.5 block text-[15px] text-fg">{s.title}</span>
                  </>
                }
                detail={s.description}
              />
            ))}
          </Rows>
        </Panel>
      )}
    </PageShell>
  );
}
