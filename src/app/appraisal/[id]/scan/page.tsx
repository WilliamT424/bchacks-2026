// S3: scan a real car over Bluetooth (?adapter=bluetooth) or play a demo car's scan (?demo=<scenario>).
// A server component, so the adapter's extra Bluetooth services come from the server's environment.
import Link from "next/link";
import { PageShell, primaryButton } from "@/components/ui";
import { config } from "@/lib/config";
import { parseServiceUuids } from "@/lib/obd/transports/bleUuids";
import { BluetoothScan } from "./BluetoothScan";
import { DemoScan } from "./DemoScan";

export const dynamic = "force-dynamic";

export default async function ScanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ demo?: string; adapter?: string }>;
}) {
  const { id } = await params;
  const { demo, adapter } = await searchParams;

  if (adapter === "bluetooth") return <BluetoothScan extraServices={parseServiceUuids(config.OBD_BLE_EXTRA_SERVICES)} />;
  if (demo) return <DemoScan scenarioId={demo} />;
  return (
    <PageShell eyebrow="SCAN" title="NOTHING TO SCAN" back={{ href: "/", label: "HOME" }}>
      <Link href={`/appraisal/${id}/connect`} className={primaryButton}>
        CONNECT A CAR
      </Link>
    </PageShell>
  );
}
