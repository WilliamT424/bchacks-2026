"use client";

import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, PageShell } from "@/components/ui";
import { VerifyBanner as ReportVerifyBanner, type Verdict } from "@/components/VerifyBanner";
import { ErrorState, PageShell, Panel, secondaryButton } from "@/components/ui";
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
      setError(
        err instanceof SyntaxError
          ? new ApiFailure("That isn't a report file.", "invalid_json", "Use the downloaded .json file.")
          : asFailure(err)
      );
    } finally {
      setBusy(false);
    }
  }

  const example = (which: "valid" | "tampered") => async () => {
    const examples = await api<Record<"valid" | "tampered", SignedCopy>>("/demo/report-examples", "POST", {});
    return examples[which];
  };

  return (
    <PageShell eyebrow="TRADE-IN TRUTH" title="Verify a report" back={{ href: "/", label: "HOME" }}>
      <p className="max-w-[60ch] text-sm leading-6 text-[var(--text-muted)]">
        Check whether a signed vehicle report is authentic or has been changed since it was created.
      </p>

      <section className="border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold">Upload a report</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Select the original JSON file downloaded with the report.
            </p>
          </div>
          <span className="font-mono-code text-xs text-[var(--peach)]">.JSON</span>
        </div>

        <label
          htmlFor="file"
          className="mt-5 flex min-h-20 cursor-pointer flex-col justify-center border border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-4 transition-colors hover:border-[var(--peach)] focus-within:border-[var(--peach)]"
        >
          <span className="font-mono-code text-sm text-[var(--peach)]">
            {fileName || "CHOOSE REPORT FILE →"}
          </span>
          <span className="mt-1 text-xs text-[var(--text-faint)]">
            {fileName ? "File selected. You can choose another." : "JSON files only"}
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
                setResult(null);
                setError(null);
              }
            }}
          />
        </label>

        <div className="my-5 flex items-center gap-3 text-xs text-[var(--text-faint)]">
          <div className="h-px flex-1 bg-[var(--border)]" />
          <span className="font-mono-code">OR PASTE JSON</span>
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>

        <label htmlFor="copy" className="block text-sm font-semibold">
          Report contents
        </label>
        <textarea
          id="copy"
          rows={5}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setFileName("");
            setResult(null);
            setError(null);
          }}
          placeholder="Paste the contents of your signed report here..."
          className="mt-2 w-full resize-y border border-[var(--border)] bg-[var(--bg)] p-3 font-mono-code text-xs leading-6 text-[var(--text)] outline-none placeholder:text-[var(--text-faint)] focus:border-[var(--peach)]"
        />

        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => run("Your copy", async () => JSON.parse(text))}
          className="mt-4 min-h-12 w-full bg-[var(--peach)] px-5 font-mono-code text-xs font-bold tracking-wider text-[#12143A] transition-colors hover:bg-[#ffe0a4] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy ? "CHECKING REPORT..." : "VERIFY REPORT →"}
        </button>
      </section>

      <section className="border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold">Try a sample</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--text-muted)]">
              See how verification reacts to a genuine report and one that has been altered.
            </p>
          </div>
          <span className="shrink-0 font-mono-code text-xs text-[var(--text-faint)]">DEMO</span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => run("Demo report · original", example("valid"))}
            className="min-h-12 border border-[var(--border)] px-4 font-mono-code text-xs tracking-wider text-[var(--text)] transition-colors hover:border-[var(--peach)] hover:text-[var(--peach)] disabled:opacity-40"
          >
            CHECK ORIGINAL
      </Panel>

      <Panel title="Try it with demo data">
        <p className="text-sm text-[var(--text-muted)]">
          Two signed reports of a demo car. In the edited copy, the odometer was rolled back after signing.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" disabled={busy} onClick={() => run("Demo report, original", example("valid"))} className={secondaryButton}>
            CHECK THE ORIGINAL
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => run("Demo report · edited copy", example("tampered"))}
            className="min-h-12 border border-[var(--border)] px-4 font-mono-code text-xs tracking-wider text-[var(--text)] transition-colors hover:border-[var(--peach)] hover:text-[var(--peach)] disabled:opacity-40"
          >
            CHECK ALTERED COPY
          </button>
        </div>
      </section>

      <div aria-live="polite" className="space-y-4">
        {error && <ErrorState error={error} />}

        {result && (
          <section className="border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6">
            <p className="mb-4 font-mono-code text-xs tracking-wider text-[var(--text-muted)]">
              {result.source.toUpperCase()}
            </p>
            <ReportVerifyBanner verdict={result} />
          </section>
        )}
      </div>

      <TryToCheat />
    </PageShell>
  );
}