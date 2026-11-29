// Web app manifest (issue #39): lets Chrome on Android add the app to the home screen and open it
// full screen, so the old phone feels like a dedicated scanner (PLAN.md §4). Installing needs HTTPS (#5).
// Offline support is out of scope.
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trade-In Truth",
    short_name: "Trade-In Truth",
    description: "OBD-II-powered vehicle trade-in appraisal tool",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#12143A",
    theme_color: "#12143A",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
