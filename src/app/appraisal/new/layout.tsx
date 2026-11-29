import type { Metadata } from "next";

export const metadata: Metadata = { title: "New appraisal" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
