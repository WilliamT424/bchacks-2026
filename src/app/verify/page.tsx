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

  return (
    <PageShell
      title="Check a copy"
      subtitle="See whether a Trade-in Truth report changed after it was signed."
      back={{ href: "/", label: "Home" }}
      light
    >
      <div aria-live="polite" className="empty:hidden">
        {error && <ErrorState error={error} />}
        {result && (
          <>
            <p className="mb-2 px-1 text-[13px] font-medium text-muted">{result.source}</p>
            <VerifyBanner verdict={result} />
          </>
        )}
      </div>

      <Panel title="Upload or paste a report">
        <span className={labelClass}>Report file (.json)</span>
        <label
          htmlFor="file"
          className="flex min-h-14 cursor-pointer items-center gap-3 rounded-sm border border-dashed border-line bg-bg px-4 text-[15px] transition-colors hover:border-info"
        >
          <Upload size={20} aria-hidden className="shrink-0 text-info" />
          <span className="min-w-0 truncate">{fileName || "Choose a file…"}</span>
        </label>
        <input
          id="file"
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (file) {
              setFileName(file.name);
              setText(await file.text());
            }
          }}
        />
        <label className={`${labelClass} mt-5`} htmlFor="copy">
          Or paste its contents
        </label>
        <textarea
          id="copy"
          rows={6}
          value={text}
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
          className="w-full rounded-sm border border-line bg-bg p-3 font-mono-code text-[13px] transition-colors focus:border-info"
        />
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => run("Your copy", async () => JSON.parse(text))}
          className={`${primaryButton} mt-3 w-full`}
        >
          {busy && <Spinner />}
          {busy ? "Checking…" : "Check this copy"}
        </button>
      </Panel>

      <Panel title="Try it with demo data">
        <p className="text-[15px] leading-6 text-muted">
          Two signed reports of a demo car. In the edited copy, the odometer was rolled back 40,000 km after signing.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button type="button" disabled={busy} onClick={() => run("Demo report, original", example("valid"))} className={secondaryButton}>
            Check the original
          </button>
          <button type="button" disabled={busy} onClick={() => run("Demo report, an edited copy", example("tampered"))} className={secondaryButton}>
            Check an edited copy
          </button>
        </div>
      </Panel>

      <TryToCheat />
    </PageShell>
  );
}
