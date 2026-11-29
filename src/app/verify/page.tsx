"use client";

import { useState } from "react";
import { api, ApiFailure, asFailure } from "@/components/api";
import { ErrorState, PageShell, Panel, secondaryButton } from "@/components/ui";
import { VerifyBanner, type Verdict } from "@/components/VerifyBanner";
import { TryToCheat } from "./TryToCheat";

type SignedCopy = { payload: unknown; signature: string; kid: string };

type Checked = Verdict & { source: string };

export default function CheckCopyPage() {
  const [text, setText] = useState("");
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
    <PageShell eyebrow="TRADE-IN TRUTH" title="Check a copy" back={{ href: "/", label: "HOME" }} light>
      <Panel title="Upload or paste a report">
        <label className="block text-sm font-semibold" htmlFor="file">
          Report file (.json)
        </label>
        <input
          id="file"
          type="file"
          accept="application/json,.json"
          className="mt-2 block min-h-11 w-full text-sm"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (file) setText(await file.text());
          }}
        />
        <label className="mt-4 block text-sm font-semibold" htmlFor="copy">
          Or paste its contents
        </label>
        <textarea
          id="copy"
          rows={6}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="mt-2 w-full border border-[var(--border)] bg-[var(--bg)] p-3 font-mono-code text-xs"
        />
        <button
          type="button"
          disabled={busy || !text.trim()}
          onClick={() => run("Your copy", async () => JSON.parse(text))}
          className={`${secondaryButton} mt-3 w-full`}
        >
          CHECK THIS COPY
        </button>
      </Panel>

      <Panel title="Try it with demo data">
        <p className="text-sm text-[var(--text-muted)]">
          Two signed reports of a demo car. In the edited copy, the odometer was rolled back 40,000 km after signing.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" disabled={busy} onClick={() => run("Demo report, original", example("valid"))} className={secondaryButton}>
            CHECK THE ORIGINAL
          </button>
          <button type="button" disabled={busy} onClick={() => run("Demo report, an edited copy", example("tampered"))} className={secondaryButton}>
            CHECK AN EDITED COPY
          </button>
        </div>
      </Panel>

      <div aria-live="polite">
        {error && <ErrorState error={error} />}
        {result && (
          <>
            <p className="mb-2 font-mono-code text-xs text-[var(--text-muted)]">{result.source.toUpperCase()}</p>
            <VerifyBanner verdict={result} />
          </>
        )}
      </div>

      <TryToCheat />
    </PageShell>
  );
}
