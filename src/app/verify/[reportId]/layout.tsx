import type { Metadata } from "next";
import { APP_NAME } from "@/lib/brand";

// Absolute: the parent layout's plain title would otherwise drop the app name here.
export const metadata: Metadata = { title: { absolute: `Report check · ${APP_NAME}` } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
