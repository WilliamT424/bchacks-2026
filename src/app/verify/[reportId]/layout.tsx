import type { Metadata } from "next";
import { headers } from "next/headers";
import { APP_NAME } from "@/lib/brand";
import { loadLinkCard } from "@/lib/report/loadCard";

// The link preview (issue #114). The image itself is opengraph-image.tsx beside this file.
export async function generateMetadata({ params }: { params: Promise<{ reportId: string }> }): Promise<Metadata> {
  const { reportId } = await params;
  const card = loadLinkCard(reportId);
  const description = "Open the link to check that this vehicle scan has not changed since it was signed.";
  // Chat apps need an absolute image address: use the one the visitor came in on (works behind a proxy).
  const incoming = await headers();
  const host = (incoming.get("x-forwarded-host") ?? incoming.get("host"))?.split(",")[0].trim();
  const proto = incoming.get("x-forwarded-proto")?.split(",")[0].trim() ?? "http";

  return {
    // Absolute: the parent layout's plain title would otherwise drop the app name here.
    title: { absolute: `Report check · ${APP_NAME}` },
    description,
    metadataBase: host ? new URL(`${proto}://${host}`) : undefined,
    openGraph: { title: card.summary, description, siteName: APP_NAME, type: "website" },
    twitter: { card: "summary_large_image", title: card.summary, description },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
