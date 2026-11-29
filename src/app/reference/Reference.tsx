"use client";
import { useEffect, useState } from "react";
import { api, asFailure } from "@/components/api";
import { CodeChip, inputClass, Notice, PageShell, Panel } from "@/components/ui";
import { DRIVE_CYCLE, monitorHint, MONITOR_HINT_NOTE, MONITOR_HINT_SOURCES, TIPS_NOTE } from "@/lib/rules/monitorHints";
import { MONITOR_PLAIN } from "@/lib/rules/plain";
import type { MonitorName } from "@/lib/scan/types";
import { matchingCodes, type ReferenceCode } from "./search";

const MONITORS = (Object.keys(MONITOR_PLAIN) as MonitorName[]).map(monitorHint);

// Asks the server rather than the phone: a phone can be on Wi-Fi that reaches nothing.
function useServerReachable(): boolean | null {
  const [reachable, setReachable] = useState<boolean | null>(null);
  useEffect(() => {
    const check = () => {
      api("/config").then(
        () => setReachable(true),
        (err) => setReachable(asFailure(err).code !== "offline"),
      );
    };
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);
  return reachable;
}

export function Reference({ codes }: { codes: ReferenceCode[] }) {
  const [query, setQuery] = useState("");
  const reachable = useServerReachable();
  const shown = matchingCodes(codes, query);

  return (
    <PageShell title="Fault code reference" back={{ href: "/", label: "Home" }}>
      {reachable === false && (
        <Notice tone="warn" role="status">
          Can&apos;t reach the server. This reference is a copy saved on this phone. Scans, recalls, VIN details, diagnosis,
          prices and report checks are not available, and none of them have run.
        </Notice>
      )}
      <Notice>
        General definitions, not a result from any car. A code is a symptom, not a diagnosis, and a maker may define it
        differently.
      </Notice>

      <Panel title="Fault codes" aside={`${shown.length} of ${codes.length}`}>
        <label htmlFor="code-search" className="sr-only">
          Search codes
        </label>
        <input
          id="code-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Code or word, e.g. P0420"
          autoComplete="off"
          spellCheck={false}
          className={inputClass}
        />
        {shown.length === 0 ? (
          <p className="mt-3 text-[15px] leading-5 text-muted">
            Not in this saved list. That doesn&apos;t mean the code is harmless or invalid.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {shown.map((entry) => (
              <li key={entry.code}>
                <CodeChip code={entry.code} />
                <p className="mt-1 text-[15px] leading-5">{entry.title.charAt(0).toUpperCase() + entry.title.slice(1)}</p>
                <p className="mt-0.5 text-[13px] leading-[18px] text-muted">{entry.description}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Unfinished self-tests" note={MONITOR_HINT_NOTE}>
        <p className="text-[15px] leading-5">{DRIVE_CYCLE}</p>
        <dl className="mt-3 space-y-3">
          {MONITORS.map(({ monitor, label, hint }) => (
            <div key={monitor}>
              <dt className="text-headline">{label}</dt>
              <dd className="mt-0.5 text-[15px] leading-5 text-muted">{hint}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13px] leading-[18px] text-muted">{TIPS_NOTE}</p>
        <ul className="mt-2">
          {MONITOR_HINT_SOURCES.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-[15px] leading-5 text-accent">
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      </Panel>
    </PageShell>
  );
}
