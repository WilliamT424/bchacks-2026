"use client";
// Step bar across the appraisal screens (issue #36): Scan, Findings, Repairs, Estimate, Order, Share.
// The current step is highlighted, steps with nothing to show yet are greyed out, and every available
// step is one tap away. It reads the appraisal itself, so a page only says which step it is.
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./api";
import { appraisalSteps, factsFor, NO_FACTS, type StepFacts, type StepId } from "./appraisalSteps";

type AppraisalFacts = Parameters<typeof factsFor>[0];

export function StepBar({ appraisalId, current }: { appraisalId: string; current: StepId }) {
  const [facts, setFacts] = useState<StepFacts>(NO_FACTS);

  useEffect(() => {
    let cancelled = false;
    api<AppraisalFacts>(`/appraisals/${appraisalId}`)
      .then((a) => !cancelled && setFacts(factsFor(a)))
      // Without the appraisal only Scan (always there) and the current step are shown as available.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [appraisalId, current]);

  const steps = appraisalSteps(appraisalId, facts);
  return (
    <nav aria-label="Appraisal steps" className="mb-6 overflow-x-auto">
      <ol className="flex min-w-max gap-1 font-mono-code text-[11px] tracking-wider">
        {steps.map((step, index) => {
          const isCurrent = step.id === current;
          const base = "flex min-h-11 items-center gap-1.5 border px-3";
          const number = <span className="text-[var(--text-faint)]">{(index + 1).toString().padStart(2, "0")}</span>;
          if (isCurrent) {
            return (
              <li key={step.id}>
                <span aria-current="step" className={`${base} border-[var(--peach)] bg-[var(--surface)] text-[var(--peach)]`}>
                  {number}
                  {step.label.toUpperCase()}
                </span>
              </li>
            );
          }
          if (!step.available) {
            return (
              <li key={step.id}>
                <span aria-disabled="true" title="Not available yet" className={`${base} border-[var(--border)] text-[var(--text-faint)]`}>
                  {number}
                  {step.label.toUpperCase()}
                </span>
              </li>
            );
          }
          return (
            <li key={step.id}>
              <Link href={step.href} className={`${base} border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--peach)] hover:text-[var(--text)]`}>
                {number}
                {step.label.toUpperCase()}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
