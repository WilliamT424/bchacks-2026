"use client";
// The photos a signed report lists, each checked by the server against the fingerprint it was signed with (issue #46).
import { useEffect, useState } from "react";
import { api, asFailure } from "./api";
import { Notice, Panel, Pill } from "./ui";

type Checked = { id: string; label?: string; status: "match" | "changed" | "missing"; url: string | null };

const STATUS = {
  match: { label: "Unchanged", tone: "ok" },
  changed: { label: "Changed after signing", tone: "bad" },
  missing: { label: "No longer stored", tone: "warn" },
} as const;

export function ReportPhotos({ reportId }: { reportId: string }) {
  const [photos, setPhotos] = useState<Checked[]>([]);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    api<{ photos: Checked[] }>(`/reports/${encodeURIComponent(reportId)}/photos`)
      .then((r) => setPhotos(r.photos))
      .catch((err) => setFailed(asFailure(err).message));
  }, [reportId]);

  if (failed) return <Notice tone="warn">The photos could not be checked. {failed}</Notice>;
  if (photos.length === 0) return null;

  return (
    <Panel title="Condition photos" aside={photos.length}>
      <ul className="grid grid-cols-2 gap-3">
        {photos.map((photo, index) => (
          <li key={photo.id} className="break-inside-avoid">
            {photo.url && (
              // eslint-disable-next-line @next/next/no-img-element -- served by our own API, already shrunk
              <img src={photo.url} alt={photo.label ?? `Condition photo ${index + 1}`} className="mb-1.5 aspect-[4/3] w-full rounded-md object-cover" />
            )}
            {photo.label && <p className="mb-1 text-[13px] text-muted">{photo.label}</p>}
            <Pill tone={STATUS[photo.status].tone}>{STATUS[photo.status].label}</Pill>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
