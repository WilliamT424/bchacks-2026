// S3: scan a real car over Bluetooth (?adapter=bluetooth) or play a demo car's scan (?demo=<scenario>).
// A server component, so the adapter's extra Bluetooth services come from the server's environment.
import { Car } from "lucide-react";
import Link from "next/link";
import { IconTile, PageShell, primaryButton } from "@/components/ui";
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
    <PageShell
      title="Nothing to scan"
      back={{ href: "/", label: "Home" }}
      footer={
        <Link href={`/appraisal/${id}/connect`} className={primaryButton}>
          Connect a car
        </Link>
      }
    >
      <section className="flex flex-col items-center rounded-lg bg-surface px-5 py-8 text-center">
        <IconTile color="var(--surface-3)">
          <Car size={18} aria-hidden />
        </IconTile>
        <h2 className="mt-3 text-headline">No car chosen</h2>
        <p className="mt-1 max-w-xs text-[15px] leading-5 text-muted">Plug in an adapter or pick a demo car first.</p>
      </section>
    </PageShell>
  );
}
