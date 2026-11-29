import type { Metadata } from "next";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Trade-In Truth",
  description: "OBD-II-powered vehicle trade-in appraisal tool",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--bg)] text-[var(--text)] print:bg-white">{children}</body>
    </html>
  );
}
