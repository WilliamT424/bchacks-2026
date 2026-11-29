"use client";

// The shop's hourly labor rate, editable on the estimate. Saved with the selection, so it survives a reload.
import { useState, type FormEvent } from "react";
import { secondaryButton } from "@/components/ui";
import { parseLaborRate } from "./laborRateInput";

export function LaborRate({
  rate,
  currency,
  disabled,
  onSave,
}: {
  rate: number;
  currency: string;
  disabled: boolean;
  onSave: (rate: number) => void;
}) {
  const [text, setText] = useState(String(rate));
  const parsed = parseLaborRate(text);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (parsed !== null && parsed !== rate) onSave(parsed);
  }

  return (
    <form onSubmit={submit} className="mt-4 border-t border-[var(--border)] pt-4">
      <label htmlFor="labor-rate" className="block font-mono-code text-xs tracking-wider text-[var(--text-muted)]">
        LABOR RATE ({currency} PER HOUR)
      </label>
      <div className="mt-2 flex gap-3">
        <input
          id="labor-rate"
          inputMode="decimal"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={parsed === null}
          aria-describedby={parsed === null ? "labor-rate-error" : undefined}
          className="min-h-12 w-28 border border-[var(--border)] bg-[var(--surface-2)] px-3 font-mono-code text-sm"
        />
        <button type="submit" disabled={disabled || parsed === null || parsed === rate} className={secondaryButton}>
          UPDATE
        </button>
      </div>
      {parsed === null && (
        <p id="labor-rate-error" className="mt-2 text-sm text-[var(--warn)]">
          Enter a rate above 0 and no more than 1000.
        </p>
      )}
    </form>
  );
}
