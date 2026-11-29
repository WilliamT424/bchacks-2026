"use client";

// The buyer's side of the live handover check (issue #162), opened from the QR code on the scanning phone.
import { useParams } from "next/navigation";
import { LiveHandover } from "@/components/LiveHandover";
import { PageShell } from "@/components/ui";

export default function HandoverViewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  return (
    <PageShell title="Handover check" subtitle="Hold this next to the scanning phone. Both should show the same check code.">
      <LiveHandover sessionId={sessionId} reportLink />
    </PageShell>
  );
}
