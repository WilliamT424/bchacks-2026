"use client";

// The shop's hourly labor rate, editable on the estimate. Saved with the selection, so it survives a reload.
import { useState, type FormEvent } from "react";
import { inputClass, tintedButton } from "@/components/ui";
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
    <form onSubmit={submit} className="px-4 pb-4 pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label htmlFor="labor-rate" className="basis-full text-[17px] sm:basis-auto sm:flex-1">
          Labor rate
        </label>
        <div className="relative flex-1 sm:flex-none">
          <input
            id="labor-rate"
            name="laborRate"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={parsed === null}
            aria-describedby={parsed === null ? "labor-rate-error" : "labor-rate-unit"}
            className={`${inputClass} tnum pr-[72px] text-right sm:w-40`}
          />
          <span id="labor-rate-unit" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] text-muted">
            {currency}/h
          </span>
        </div>
        {/* Only offered once there is something to save. */}
        {text.trim() !== String(rate) && (
          <button type="submit" disabled={disabled || parsed === null || parsed === rate} className={tintedButton}>
            Update
          </button>
        )}
      </div>
      {parsed === null && (
        <p id="labor-rate-error" className="mt-2 px-1 text-[15px] text-warn">
          Enter a rate above 0 and no more than 1000.
        </p>
      )}
    </form>
  );
}
