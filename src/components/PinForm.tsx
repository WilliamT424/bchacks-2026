"use client";
// One PIN field and a button. `onPin` runs only after the server accepted the PIN.
import { useState } from "react";
import { asFailure } from "./api";
import { checkPin } from "./kiosk";
import { inputClass, primaryButton, Spinner } from "./ui";

export function PinForm({ submitLabel, onPin }: { submitLabel: string; onPin: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!pin.trim()) return setError("Enter your PIN.");
    setBusy(true);
    setError("");
    try {
      await checkPin(pin.trim());
      setPin("");
      onPin();
    } catch (err) {
      setError(asFailure(err).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="staff-pin" className="sr-only">
        PIN
      </label>
      <input
        id="staff-pin"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        placeholder="PIN"
        value={pin}
        onChange={(event) => setPin(event.target.value)}
        aria-invalid={error ? true : undefined}
        className={`${inputClass} tnum`}
      />
      <p aria-live="polite" className="mt-2 min-h-5 px-1 text-[15px] text-bad">
        {error}
      </p>
      <button type="submit" disabled={busy} className={`${primaryButton} mt-2 w-full`}>
        {busy && <Spinner />}
        {submitLabel}
      </button>
    </form>
  );
}
