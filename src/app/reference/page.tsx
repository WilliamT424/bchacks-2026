// Fault codes and self-test guidance, readable without a connection (issue #171). Built once with the app and
// saved on the phone by public/sw.js. It holds general definitions only: nothing about any car.
import type { Metadata } from "next";
import { kbCodes, kbLookup } from "@/lib/ai/kb";
import { plainForCode } from "@/lib/rules/plain";
import { Reference } from "./Reference";

export const metadata: Metadata = { title: "Fault code reference" };
export const dynamic = "force-static";

export default function ReferencePage() {
  const codes = kbCodes()
    .sort()
    .map((code) => ({ code, title: plainForCode(code).title, description: kbLookup(code)?.description ?? "" }));
  return <Reference codes={codes} />;
}
