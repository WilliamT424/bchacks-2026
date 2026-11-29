"use client";
// Installs public/sw.js (issue #171). Needs HTTPS or localhost; elsewhere the app works as before.
import { useEffect } from "react";

export function OfflineSetup() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // `next dev` reuses file names, so a worker left by a built app would serve old code there.
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((found) => found.forEach((r) => r.unregister()), () => {});
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
