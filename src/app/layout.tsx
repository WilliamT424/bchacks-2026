import type { Metadata, Viewport } from "next";
import { KioskGuard } from "@/components/KioskGuard";
import { OfflineSetup } from "@/components/OfflineSetup";
import { APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME } from "@/lib/brand";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_DESCRIPTION,
  // The manifest comes from src/app/manifest.ts. These cover iOS, which ignores most of it.
  appleWebApp: { capable: true, title: APP_SHORT_NAME, statusBarStyle: "black-translucent" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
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
        <KioskGuard />
        <OfflineSetup />
      </body>
    </html>
  );
}
