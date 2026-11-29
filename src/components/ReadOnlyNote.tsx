// Tells the reader what the tool can't do (issue #117). It describes the app, never the seller.
import { Lock } from "lucide-react";

export function ReadOnlyNote({ className = "", text }: { className?: string; text?: string }) {
  return (
    <p className={`flex items-start gap-2 px-4 text-[13px] leading-[18px] text-muted ${className}`}>
      <Lock size={16} aria-hidden className="mt-px shrink-0" />
      <span>{text ?? "Read-only scan: this app can't clear codes or change anything on the car."}</span>
    </p>
  );
}
