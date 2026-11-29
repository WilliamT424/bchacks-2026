"use client";

import { ChevronRight, FileCheck2, FilePen, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, IconTile, labelClass, PageShell, Panel, primaryButton, secondaryButton, Spinner } from "@/components/ui";
import { VerifyBanner, type Verdict } from "@/components/VerifyBanner";
import { reveal, TryToCheat } from "./TryToCheat";

type SignedCopy = { payload: unknown; signature: string; kid: string };

type Checked = Verdict & { source: string };

// A tappable list row (iOS inset grouped), for the two sample checks.
const sampleRow =
  "flex min-h-[52px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-fill active:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40";

export default function CheckCopyPage() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<Checked | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const verdictRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result || error) reveal(verdictRef.current);
  }, [result, error]);

  async function run(source: string, copy: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const verdict = await api<Verdict>("/reports/verify", "POST", await copy());
      setResult({ ...verdict, source });
    } catch (err) {
      setError(err instanceof SyntaxError ? new ApiFailure("That isn't a report file.", "invalid_json", "Use the downloaded .json file.") : asFailure(err));
    } finally {
      setBusy(false);
    }
  }

  const example = (which: "valid" | "tampered") => async () => {
    const examples = await api<Record<"valid" | "tampered", SignedCopy>>("/demo/report-examples", "POST", {});
    return examples[which];
  };

  function reset() {
    setResult(null);
    setError(null);
  }

  return (
    <PageShell
      title="Verify a report"
      subtitle="Check whether a signed vehicle report is authentic or has been changed since it was created."
      back={{ href: "/", label: "Home" }}
    >
      <Panel title="Upload a report">
        <p className="mb-4 text-[15px] leading-5 text-muted">Select the original JSON file downloaded with the report.</p>
        <label
          htmlFor="file"
          className="flex min-h-[60px] cursor-pointer items-center gap-3.5 rounded-md bg-fill px-4 py-3 transition-[background-color,box-shadow] focus-within:shadow-[0_0_0_2px_var(--accent)] hover:bg-fill-strong active:bg-fill-strong"
        >
          <IconTile>
            <Upload size={18} aria-hidden />
          </IconTile>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-semibold leading-[22px] text-accent">{fileName || "Choose report file…"}</span>
            <span className="block text-[13px] leading-[18px] text-muted">{fileName ? "File selected. You can choose another." : "JSON files only"}</span>
          </span>
          <ChevronRight size={18} strokeWidth={2.5} aria-hidden className="shrink-0 text-faint" />
          <input
            id="file"
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (file) {
                setText(await file.text());
                setFileName(file.name);
                reset();
              }
            }}
          />
        </label>

        <div className="my-5 flex items-center gap-3 text-[13px] text-muted">
          <div className="h-[0.5px] flex-1 bg-separator" />
          or paste JSON
          <div className="h-[0.5px] flex-1 bg-separator" />
        </div>

        <label className={labelClass} htmlFor="copy">
          Report contents
        </label>
        <textarea
          id="copy"
          rows={5}
          value={text}
          spellCheck={false}
          onChange={(event) => {
            setText(event.target.value);
            setFileName("");
            reset();
          }}
          placeholder="Paste the contents of your signed report here…"
          className="block w-full resize-y rounded-[12px] border-0 bg-fill px-4 py-3 font-mono-code text-[13px] leading-5 text-fg outline-none transition-shadow placeholder:text-faint focus:shadow-[0_0_0_2px_var(--accent)]"
        />
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => run("Your copy", async () => JSON.parse(text))}
          className={`${primaryButton} mt-4 w-full`}
        >
          {busy && <Spinner />}
          {busy ? "Checking report…" : "Verify report"}
        </button>
      </Panel>

      <Panel title="Try a sample" aside="Demo" note="See how verification reacts to a genuine report and one that has been altered." flush>
        <ul className="ios-rows ios-rows-icons">
          <li>
            <button type="button" disabled={busy} onClick={() => run("Demo report · original", example("valid"))} className={sampleRow}>
              <IconTile color="var(--accent-fill)">
                <FileCheck2 size={18} aria-hidden />
              </IconTile>
              <span className="flex-1 text-[17px]">Check original</span>
              <ChevronRight size={18} strokeWidth={2.5} aria-hidden className="shrink-0 text-faint opacity-70" />
            </button>
          </li>
          <li>
            <button type="button" disabled={busy} onClick={() => run("Demo report · edited copy", example("tampered"))} className={sampleRow}>
              <IconTile color="var(--accent-fill)">
                <FilePen size={18} aria-hidden />
              </IconTile>
              <span className="flex-1 text-[17px]">Check altered copy</span>
              <ChevronRight size={18} strokeWidth={2.5} aria-hidden className="shrink-0 text-faint opacity-70" />
            </button>
          </li>
        </ul>
      </Panel>

      <div ref={verdictRef} aria-live="polite" className="scroll-mb-4 space-y-2 empty:hidden">
        {error && <ErrorState error={error} />}
        {result && (
          <>
            <p className="px-4 text-[13px] leading-[18px] text-muted">{result.source}</p>
            <VerifyBanner verdict={result} />
          </>
        )}
      </div>

      <Link href="/verify/compare" className={`${secondaryButton} w-full`}>
        Compare two reports
      </Link>

      <TryToCheat />
    </PageShell>
  );
}
