"use client";

import { Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, inputClass, labelClass, primaryButton, Spinner, tintedButton } from "@/components/ui";
import type { VehicleInfo } from "@/lib/enrich/types";

function Field({
  label,
  hint,
  value,
  onChange,
  className = "",
  ...input
}: { label: string; hint?: string; value: string; onChange: (value: string) => void } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "onChange" | "value"
>) {
  return (
    <label className="block">
      <span className={labelClass}>
        {label}
        {hint && <span className="font-normal text-muted"> {hint}</span>}
      </span>
      <input {...input} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputClass} ${className}`} />
    </label>
  );
}

// The vehicle typed in by hand, for when the car's VIN can't be read or decoded. A VIN typed here only fills the
// fields below; it is not saved or treated as read from the car.
export function VehicleForm({ appraisalId, current, onSaved }: { appraisalId: string; current: VehicleInfo | null; onSaved: () => void }) {
  const [vin, setVin] = useState("");
  const [year, setYear] = useState(current ? String(current.year) : "");
  const [make, setMake] = useState(current?.make ?? "");
  const [model, setModel] = useState(current?.model ?? "");
  const [litres, setLitres] = useState(current?.engine.displacementL ? String(current.engine.displacementL) : "");
  const [busy, setBusy] = useState<"lookup" | "save" | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  // Kept from a VIN lookup so the trim, engine and fuel aren't lost on save.
  const [decoded, setDecoded] = useState<VehicleInfo | null>(null);

  async function lookUp() {
    setBusy("lookup");
    setError(null);
    try {
      const found = await api<VehicleInfo>("/vin", "POST", { vin: vin.trim() });
      setDecoded(found);
      setYear(String(found.year));
      setMake(found.make);
      setModel(found.model);
      setLitres(found.engine.displacementL ? String(found.engine.displacementL) : "");
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setBusy(null);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy("save");
    setError(null);
    const same = decoded && String(decoded.year) === year && decoded.make === make && decoded.model === model ? decoded : null;
    try {
      await api(`/appraisals/${appraisalId}/vehicle`, "PUT", {
        year: Number(year),
        make: make.trim(),
        model: model.trim(),
        ...(same?.trim ? { trim: same.trim } : {}),
        ...(same?.fuel ? { fuel: same.fuel } : {}),
        engine: { ...same?.engine, displacementL: litres ? Number(litres) : undefined },
      });
      onSaved();
    } catch (err) {
      setError(asFailure(err));
      setBusy(null);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <Field
          label="VIN"
          hint="(optional, fills in the rest)"
          value={vin}
          onChange={setVin}
          maxLength={17}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          className="font-mono-code tracking-wide"
        />
        <button type="button" onClick={lookUp} disabled={busy !== null || vin.trim().length !== 17} className={`${tintedButton} mt-3 w-full`}>
          {busy === "lookup" ? <Spinner /> : <Search size={18} aria-hidden />}
          {busy === "lookup" ? "Looking up…" : "Look up VIN"}
        </button>
      </div>
      <Field label="Year" value={year} onChange={setYear} type="number" inputMode="numeric" min={1981} max={2100} required className="tnum" />
      <Field label="Make" value={make} onChange={setMake} maxLength={60} required />
      <Field label="Model" value={model} onChange={setModel} maxLength={80} required />
      <Field
        label="Engine size in litres"
        hint="(optional)"
        value={litres}
        onChange={setLitres}
        type="number"
        inputMode="decimal"
        min={0.1}
        max={20}
        step={0.1}
        className="tnum"
      />
      {error && <ErrorState error={error} />}
      <button type="submit" disabled={busy !== null} className={`${primaryButton} w-full`}>
        {busy === "save" && <Spinner />}
        {busy === "save" ? "Saving…" : "Save vehicle"}
      </button>
    </form>
  );
}
