"use client";

// Share and Copy link buttons for a report link (#37). Share opens the phone's share menu (messages, email …)
// through `navigator.share`; Copy link stays as the fallback. Both need a secure page (HTTPS or localhost), so over
// plain HTTP on the LAN only Copy link shows, and when the clipboard is blocked too we say so: the link is on screen.
import { Check, Copy, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { primaryButton, secondaryButton } from "./ui";

type Status = "idle" | "copied" | "copy-failed";

export function canUseShareMenu(nav: unknown = globalThis.navigator): boolean {
  return typeof (nav as { share?: unknown } | undefined)?.share === "function";
}

export function ShareLinkButtons({
  url,
  title,
  text,
  shareClassName = primaryButton,
}: {
  url: string;
  title: string;
  text?: string;
  /** The Share button's style: primary where sharing is the main action, secondary where another button is. */
  shareClassName?: string;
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
        <button type="button" onClick={share} className={shareClassName}>
          <Share2 size={18} aria-hidden />
          Share
        </button>
      )}
      <button type="button" onClick={copy} className={secondaryButton}>
        {status === "copied" ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
        {status === "copied" ? "Copied" : "Copy link"}
      </button>
      <p className="col-span-full text-center text-[13px] text-muted empty:hidden" role="status" aria-live="polite">
        {status === "copied" && <span className="sr-only">Link copied</span>}
        {status === "copy-failed" && "Couldn't copy on this page. Press and hold the link above to copy it."}
      </p>
    </>
  );
}
