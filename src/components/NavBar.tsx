"use client";
// The iOS 26 navigation bar (docs/design.md): content scrolls under a blurred edge, the back button and actions
// float as glass capsules, and the large title's text moves into the bar once it scrolls away.
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

export const PAGE_TITLE_ID = "page-title";

export function NavBar({
  back,
  action,
  title,
}: {
  back?: { href: string; label: string };
  action?: ReactNode;
  /** Plain-text title shown in the bar after the large title scrolls under it. */
  title?: string;
}) {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const heading = document.getElementById(PAGE_TITLE_ID);
    if (!heading || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting), {
      rootMargin: "-56px 0px 0px 0px",
    });
    observer.observe(heading);
    return () => observer.disconnect();
  }, []);

  return (
    <header className="scroll-edge-top sticky top-0 z-30 pt-[env(safe-area-inset-top)] print:hidden">
      <div className="mx-auto flex min-h-[60px] max-w-[720px] items-center gap-2 px-4">
        <div className="flex min-w-11 shrink-0 items-center">
          {back && (
            <Link
              href={back.href}
              aria-label={`Back to ${back.label}`}
              title={back.label}
              className="glass inline-flex h-11 w-11 items-center justify-center rounded-full text-fg transition-transform duration-150 ease-out active:scale-95"
            >
              <ChevronLeft size={24} strokeWidth={2.25} aria-hidden className="-ml-0.5" />
            </Link>
          )}
        </div>
        <p
          aria-hidden
          className={`pointer-events-none min-w-0 flex-1 truncate text-center text-headline transition-opacity duration-200 ${compact && title ? "opacity-100" : "opacity-0"}`}
        >
          {title}
        </p>
        <div className="flex shrink-0 items-center justify-end gap-2">{action}</div>
      </div>
    </header>
  );
}
