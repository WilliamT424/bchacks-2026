import type { Metadata } from "next";

export const metadata: Metadata = { title: "Connect the car" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
