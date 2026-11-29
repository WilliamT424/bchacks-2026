"use client";

// Share and Copy link rows for a report link (#37). Share opens the phone's share menu (messages, email …)
// through `navigator.share`; Copy link stays as the fallback. Both need a secure page (HTTPS or localhost), so over
// plain HTTP on the LAN only Copy link shows, and when the clipboard is blocked too we say so: the link is on screen.
// Renders list items: put it inside an inset list.
import { Check, Copy, Share2 } from "lucide-react";
import { useEffect, useState } from "react";

type Status = "idle" | "copied" | "copy-failed";

export function canUseShareMenu(nav: unknown = globalThis.navigator): boolean {
  return typeof (nav as { share?: unknown } | undefined)?.share === "function";
}

export function ShareLinkButtons({
  url,
  title,
  text,
  rowClassName,
  iconClassName,
}: {
  url: string;
  title: string;
  text?: string;
  rowClassName?: string;
  iconClassName?: string;
}) {
  // Checked after mounting, so the server render and the first client render match.
  const [canShare, setCanShare] = useState(false);
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => setCanShare(canUseShareMenu()), []);
  useEffect(() => setStatus("idle"), [url]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("copy-failed");
    }
  }

  async function share() {
    try {
      await navigator.share({ title, text, url });
    } catch (error) {
      // Closing the share menu rejects with AbortError: nothing to do. Anything else: copy instead.
      if ((error as { name?: string } | null)?.name !== "AbortError") await copy();
    }
  }

  return (
    <>
      {canShare && (
        <li>
          <button type="button" onClick={share} className={rowClassName}>
            <span className={iconClassName}>
              <Share2 size={22} aria-hidden />
            </span>
            Share
          </button>
        </li>
      )}
      <li>
        <button type="button" onClick={copy} className={rowClassName}>
          <span className={iconClassName}>{status === "copied" ? <Check size={22} aria-hidden /> : <Copy size={22} aria-hidden />}</span>
          {status === "copied" ? "Copied" : "Copy link"}
        </button>
        {status === "copy-failed" && (
          <p role="alert" className="px-4 pb-3 text-[13px] text-warn">
            Couldn&apos;t copy on this page. Press and hold the link above to copy it.
          </p>
        )}
        <p className="sr-only" aria-live="polite">
          {status === "copied" ? "Link copied" : ""}
        </p>
      </li>
    </>
  );
}
