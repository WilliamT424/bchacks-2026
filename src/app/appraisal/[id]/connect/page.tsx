"use client";

import { Bluetooth, Car } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { AdapterHelp, ObdPortGuide } from "@/components/ObdPortGuide";
import { ErrorState, IconTile, Loading, PageShell, Panel, primaryButton, Row, Rows } from "@/components/ui";
import { UnsavedScanOffer } from "@/components/UnsavedScanOffer";

type Scenario = { id: string; title: string; description: string; hero: boolean; vehicleLabel: string };

export default function ConnectPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [demo, setDemo] = useState<{ notice: string; scenarios: Scenario[] } | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  // "Scan again" comes from findings, so back should return there.
  const [scanned, setScanned] = useState(false);
  useEffect(() => {
    api<{ scan: unknown }>(`/appraisals/${id}`)
      .then((a) => setScanned(Boolean(a.scan)))
      .catch(() => undefined);
  }, [id]);

  const load = useCallback(() => {
    setError(null);
    api<{ notice: string; scenarios: Scenario[] }>("/demo/scenarios")
      .then(setDemo)
      .catch((err) => setError(asFailure(err)));
  }, []);

  useEffect(load, [load]);

  return (
    <PageShell
      steps={{ appraisalId: id, current: "scan" }}
      title="Connect the car"
      back={scanned ? { href: `/appraisal/${id}/findings`, label: "Findings" } : { href: "/", label: "Home" }}
      footer={
        <Link href={`/appraisal/${id}/scan?adapter=bluetooth`} className={primaryButton}>
          <Bluetooth size={20} aria-hidden />
          Connect adapter
        </Link>
      }
    >
      <UnsavedScanOffer appraisalId={id} onUploaded={() => router.push(`/appraisal/${id}/findings`)} />
      <div>
        <Panel title="Bluetooth adapter">
          <ObdPortGuide />
        </Panel>
        <div className="mt-6">
          <AdapterHelp />
        </div>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !demo ? (
        <Loading label="Loading demo cars…" />
      ) : (
        <Panel title="Use a demo car" note={demo.notice} flush>
          <Rows icons>
            {demo.scenarios.map((s) => (
              <Row
                key={s.id}
                href={`/appraisal/${id}/scan?demo=${s.id}`}
                icon={
                  <IconTile color={s.hero ? "var(--accent-fill)" : "var(--surface-3)"}>
                    <Car size={18} aria-hidden />
                  </IconTile>
                }
                label={
                  <>
                    {s.hero && <span className="mb-0.5 block text-[13px] font-semibold leading-[18px] text-accent">Looks perfect… or is it?</span>}
                    <span className="font-semibold">{s.vehicleLabel}</span>
                    <span className="mt-0.5 block text-[15px] leading-5">{s.title}</span>
                  </>
                }
                // The label already names the car.
                detail={s.description.replace(`${s.vehicleLabel}. `, "")}
              />
            ))}
          </Rows>
        </Panel>
      )}
    </PageShell>
  );
}
