import type { Metadata } from "next";

export const metadata: Metadata = { title: "Ask about this car" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
