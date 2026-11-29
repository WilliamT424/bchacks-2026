"use client";

// Two signed reports side by side (issue #172). Public: a buyer pastes the two verify links they were given.
// Each report is checked first, and one that does not pass contributes no values.
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { asFailure, ApiFailure } from "@/components/api";
import { ErrorState, inputClass, labelClass, Loading, Notice, PageShell, Panel, primaryButton } from "@/components/ui";
import { VERDICT_LOOK } from "@/components/VerifyBanner";
import { verifyReport, type VerifyResult } from "@/components/verifyReport";
import { reportIdFrom, sideBySide } from "@/lib/report/sideBySide";

type Ids = [string, string];

const NAMES = ["Report A", "Report B"] as const;

function Checked({ name, id, result }: { name: string; id: string; result: VerifyResult }) {
  const { Icon, tone, title } = VERDICT_LOOK[result.verdict.status];
  const passed = result.verdict.status === "verified" && result.report;
  return (
    <li className="flex items-start gap-3 px-4 py-3.5">
      <Icon size={24} aria-hidden className="mt-px shrink-0" style={{ color: `var(--${tone})` }} />
      <div className="min-w-0 flex-1">
        <p className="text-headline">
          {name}: {title}
        </p>
        <p className="mt-0.5 text-[15px] leading-5 text-muted">
          {passed
            ? `Scanned ${new Date(result.report!.scannedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
            : `${result.verdict.message} Its details are not shown.`}
        </p>
        <Link href={`/verify/${id}`} className="mt-1 inline-flex min-h-11 items-center text-[15px] text-accent">
          Open {name.replace("Report", "report")}
        </Link>
      </div>
    </li>
  );
}

export default function ComparePage() {
  const [links, setLinks] = useState<Ids>(["", ""]);
  const [ids, setIds] = useState<Ids | null>(null);
  const [results, setResults] = useState<[VerifyResult, VerifyResult] | null>(null);
  const [error, setError] = useState<ApiFailure | null>(null);
  const [badLink, setBadLink] = useState(false);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const a = reportIdFrom(query.get("a") ?? "");
    const b = reportIdFrom(query.get("b") ?? "");
    setLinks([a ?? "", b ?? ""]);
    if (a && b) setIds([a, b]);
  }, []);

  const load = useCallback(() => {
    if (!ids) return;
    let current = true;
    setError(null);
    setResults(null);
    Promise.all([verifyReport(ids[0]), verifyReport(ids[1])])
      .then((both) => current && setResults(both))
      .catch((err) => current && setError(asFailure(err)));
    return () => {
      current = false;
    };
  }, [ids]);

  useEffect(load, [load]);

  function change(index: 0 | 1, value: string) {
    setLinks((old) => (index === 0 ? [value, old[1]] : [old[0], value]));
    setBadLink(false);
    // The shown comparison no longer matches what is in the boxes.
    setIds(null);
    setResults(null);
    setError(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const a = reportIdFrom(links[0]);
    const b = reportIdFrom(links[1]);
    if (!a || !b) return setBadLink(true);
    window.history.replaceState(null, "", `?a=${a}&b=${b}`);
    setIds([a, b]);
  }

  const passed = (r: VerifyResult) => (r.verdict.status === "verified" ? r.report : null);
  const comparison = results ? sideBySide(passed(results[0]), passed(results[1])) : null;

  return (
    <PageShell title="Compare two reports" subtitle="Put two signed vehicle scans side by side." back={{ href: "/verify", label: "Verify" }}>
      <form onSubmit={submit} className="space-y-4">
        {NAMES.map((name, i) => (
          <div key={name}>
            <label className={labelClass} htmlFor={`report-${i}`}>
              {name} link
            </label>
            <input
              id={`report-${i}`}
              className={inputClass}
              value={links[i]}
              onChange={(event) => change(i as 0 | 1, event.target.value)}
              placeholder="Paste a verify link"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>
        ))}
        {badLink && (
          <Notice tone="bad" role="alert">
            Paste two report links. A report link has /verify/ in it.
          </Notice>
        )}
        <button type="submit" className={`${primaryButton} w-full`} disabled={!links[0].trim() || !links[1].trim()}>
          Compare
        </button>
      </form>

      {error && <ErrorState error={error} onRetry={load} />}
      {ids && !results && !error && <Loading label="Checking both signatures…" />}

      {ids && results && comparison && (
        <>
          <Panel title="Signature check" flush>
            <ul className="ios-rows">
              {NAMES.map((name, i) => (
                <Checked key={name} name={name} id={ids[i]} result={results[i]} />
              ))}
            </ul>
          </Panel>
          {comparison.notices.map((notice) => (
            <Notice key={notice} tone="warn">
              {notice}
            </Notice>
          ))}
          {comparison.sections.map((section) => (
            <Panel key={section.title} title={section.title} flush>
              <ul className="ios-rows">
                {section.rows.map((row) => (
                  <li key={row.label} className="px-4 py-3">
                    <p className="text-[13px] leading-[18px] text-muted">{row.label}</p>
                    <dl className="mt-1 grid grid-cols-2 gap-3">
                      {([row.a, row.b] as const).map((value, i) => (
                        <div key={NAMES[i]} className="min-w-0">
                          <dt className="text-[13px] leading-[18px] text-muted">{NAMES[i]}</dt>
                          <dd className="tnum break-words text-[15px] leading-5">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
          <p className="px-4 text-[13px] leading-[18px] text-muted">
            This lists what each car&apos;s computer reported. It does not say which car to buy, and it is not a mechanical inspection.
          </p>
        </>
      )}
    </PageShell>
  );
}
