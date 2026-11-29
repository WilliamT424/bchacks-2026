"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, labelClass, PageShell, Panel, primaryButton, secondaryButton, Spinner } from "@/components/ui";
import { VerifyBanner, type Verdict } from "@/components/VerifyBanner";
import { TryToCheat } from "./TryToCheat";

type SignedCopy = { payload: unknown; signature: string; kid: string };

type Checked = Verdict & { source: string };

export default function CheckCopyPage() {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<Checked | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);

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
      <Panel title="Upload a report" aside={<span className="font-mono-code text-[13px] text-peach">.json</span>}>
        <p className="mb-3 text-[15px] text-muted">Select the original JSON file downloaded with the report.</p>
        <label
          htmlFor="file"
          className="flex min-h-16 cursor-pointer items-center gap-3 rounded-sm border border-dashed border-line bg-bg px-4 py-3 transition-colors focus-within:border-peach hover:border-peach"
        >
          <Upload size={20} aria-hidden className="shrink-0 text-peach" />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{fileName || "Choose report file…"}</span>
            <span className="block text-[13px] text-muted">{fileName ? "File selected. You can choose another." : "JSON files only"}</span>
          </span>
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
          <div className="h-px flex-1 bg-separator" />
          or paste JSON
          <div className="h-px flex-1 bg-separator" />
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
          className="w-full resize-y rounded-sm border border-line bg-bg p-3 font-mono-code text-[13px] leading-6 text-fg transition-colors placeholder:text-faint focus:border-peach"
        />
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => run("Your copy", async () => JSON.parse(text))}
          className={`${primaryButton} mt-3 w-full`}
        >
          {busy && <Spinner />}
          {busy ? "Checking report…" : "Verify report"}
        </button>
      </Panel>

      <Panel title="Try a sample" aside={<span className="text-[13px] text-muted">Demo</span>}>
        <p className="text-[15px] leading-6 text-muted">See how verification reacts to a genuine report and one that has been altered.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button type="button" disabled={busy} onClick={() => run("Demo report · original", example("valid"))} className={secondaryButton}>
            Check original
          </button>
          <button type="button" disabled={busy} onClick={() => run("Demo report · edited copy", example("tampered"))} className={secondaryButton}>
            Check altered copy
          </button>
        </div>
      </Panel>

      <div aria-live="polite" className="space-y-2 empty:hidden">
        {error && <ErrorState error={error} />}
        {result && (
          <>
            <p className="px-1 text-[13px] font-medium text-muted">{result.source}</p>
            <VerifyBanner verdict={result} />
          </>
        )}
      </div>

      <TryToCheat />
    </PageShell>
  );
}
