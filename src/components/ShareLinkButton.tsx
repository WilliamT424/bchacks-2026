"use client";

// Opens the phone's share menu (texts, email, chat apps) with a report link filled in (#37).
// Hidden where the browser has no share menu (most desktops, plain HTTP); Copy link stays as the fallback.
import { Share } from "lucide-react";
import { useEffect, useState } from "react";
import { secondaryButton } from "./ui";

export function ShareLinkButton({ url, title, text }: { url: string; title: string; text: string }) {
  // Checked after mount so the server render and the first client render match.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);

  if (!canShare) return null;

  async function share() {
    try {
      await navigator.share({ title, text, url });
    } catch {
      // The user closed the menu, or the browser refused: nothing to do, Copy link is still there.
    }
  }

  return (
    <button type="button" onClick={share} className={secondaryButton}>
      <Share size={18} aria-hidden />
      Share link
    </button>
  );
}
