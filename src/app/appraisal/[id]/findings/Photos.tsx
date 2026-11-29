"use client";
// Condition photos of the car (issue #46). A signed report lists each photo's fingerprint, so a swapped one shows.

import { Camera, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { shrinkPhoto } from "@/components/shrinkPhoto";
import { ErrorState, ghostBase, inputClass, labelClass, Panel, Spinner, tintedButton } from "@/components/ui";

type Photo = { id: string; label: string | null; url: string };

export function Photos({ appraisalId }: { appraisalId: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [reminder, setReminder] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiFailure | null>(null);

  const load = useCallback(async () => {
    const found = await api<{ photos: Photo[]; reminder: string }>(`/appraisals/${appraisalId}/photos`);
    setPhotos(found.photos);
    setReminder(found.reminder);
  }, [appraisalId]);

  useEffect(() => {
    load().catch((err) => setError(asFailure(err)));
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(asFailure(err));
    } finally {
      setBusy(false);
    }
  }

  function added(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same photo can be picked again
    if (!file) return;
    void run(async () => {
      const image = await shrinkPhoto(file).catch(() => {
        throw new ApiFailure("That file couldn't be read as a photo.", "invalid_request", null);
      });
      await api(`/appraisals/${appraisalId}/photos`, "POST", { image, mediaType: "image/jpeg", label: label.trim() || undefined });
      setLabel("");
    });
  }

  return (
    <Panel
      title="Condition photos"
      aside={photos.length || undefined}
      note="A signed report includes the photos saved when you sign. If you already signed one, sign again to add new ones."
    >
      <div className="space-y-3">
        {photos.length > 0 && (
          <ul className="grid grid-cols-2 gap-3">
            {photos.map((photo, index) => (
              <li key={photo.id}>
                {/* eslint-disable-next-line @next/next/no-img-element -- served by our own API, already shrunk */}
                <img src={photo.url} alt={photo.label ?? `Condition photo ${index + 1}`} className="aspect-[4/3] w-full rounded-md object-cover" />
                {photo.label && <p className="mt-1 text-[13px] text-muted">{photo.label}</p>}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Remove ${photo.label ?? `photo ${index + 1}`}`}
                  onClick={() => run(() => api(`/appraisals/${appraisalId}/photos/${photo.id}`, "DELETE"))}
                  className={`${ghostBase} text-bad -ml-3`}
                >
                  <Trash2 size={18} aria-hidden />
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="block">
          <span className={labelClass}>
            What it shows <span className="font-normal text-muted">(optional)</span>
          </span>
          <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} className={inputClass} />
        </label>
        {reminder && <p className="text-[15px] leading-5 text-muted">{reminder}</p>}
        <label className={`${tintedButton} w-full cursor-pointer focus-within:outline focus-within:outline-2`}>
          {busy ? <Spinner /> : <Camera size={20} aria-hidden />}
          {busy ? "Saving…" : "Add a photo"}
          <input type="file" accept="image/*" capture="environment" onChange={added} disabled={busy} className="sr-only" />
        </label>
        {error && <ErrorState error={error} />}
      </div>
    </Panel>
  );
}
