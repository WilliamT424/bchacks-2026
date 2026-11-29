import type { Metadata, Viewport } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Trade-In Truth",
  description: "OBD-II-powered vehicle trade-in appraisal tool",
  // The manifest comes from src/app/manifest.ts. These cover iOS, which ignores most of it.
  appleWebApp: { capable: true, title: "Trade-In Truth", statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#12143A",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bg text-fg print:bg-white">
        <a href="#main" className="skip-link print:hidden">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
