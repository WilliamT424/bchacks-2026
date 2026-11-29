import Link from "next/link";
import { PageShell, primaryButton } from "@/components/ui";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <PageShell title="Page not found">
      <div className="rounded-lg bg-surface p-4">
        <p className="text-[17px]">We couldn&apos;t find that page. Check the address, or start from home.</p>
        <Link href="/" className={`${primaryButton} mt-4 w-full`}>
          Go home
        </Link>
      </div>
    </PageShell>
  );
}
