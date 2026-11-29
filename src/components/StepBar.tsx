"use client";
// Step bar across the appraisal screens (issue #36): Scan, Findings, Repairs, Estimate, Order, Share.
// Styled as an iOS segmented control (docs/design.md): six equal segments that fit a 320 px phone without
// scrolling, the current step is the raised segment, steps with nothing to show yet are dimmed, and every available step is one tap away. It reads the appraisal itself,
// so a page only says which step it is.
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "./api";
import { appraisalSteps, factsFor, NO_FACTS, type StepFacts, type StepId } from "./appraisalSteps";

type AppraisalFacts = Parameters<typeof factsFor>[0];

// What the last screen learned, so the bar doesn't grey out and fill in again on every step (issue #130).
const seen = new Map<string, StepFacts>();

export function StepBar({ appraisalId, current }: { appraisalId: string; current: StepId }) {
  const [facts, setFacts] = useState<StepFacts>(() => seen.get(appraisalId) ?? NO_FACTS);
  useEffect(() => {
    let cancelled = false;
    api<AppraisalFacts>(`/appraisals/${appraisalId}`)
      .then((a) => {
        const next = factsFor(a);
        seen.set(appraisalId, next);
        if (!cancelled) setFacts(next);
      })
      // Without the appraisal only Scan (always there) and the current step are shown as available.
      .catch(() => {
        seen.delete(appraisalId);
        if (!cancelled) setFacts(NO_FACTS);
      });
    return () => {
      cancelled = true;
    };
  }, [appraisalId, current]);

  const steps = appraisalSteps(appraisalId, facts);
  return (
    <nav aria-label="Appraisal steps" className="mb-5 print:hidden">
      <ol className="grid grid-cols-6 gap-0.5 rounded-md bg-fill p-0.5 text-caption2 font-semibold">
        {steps.map((step, index) => {
          const isCurrent = step.id === current;
          const base = "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[14px] transition-colors duration-150";
          const number = <span className="tnum text-footnote opacity-60">{index + 1}</span>;
          if (isCurrent) {
            return (
              <li key={step.id}>
                <span
                  aria-current="step"
                  className={`${base} bg-surface-3 text-fg shadow-[0_3px_8px_rgba(0,0,0,0.25),0_0_0_0.5px_rgba(255,255,255,0.06)]`}
                >
                  {number}
                  {step.label}
                </span>
              </li>
            );
          }
          if (!step.available) {
            return (
              <li key={step.id}>
                <span aria-disabled="true" title="Not available yet" className={`${base} text-faint opacity-60`}>
                  {number}
                  {step.label}
                </span>
              </li>
            );
          }
          return (
            <li key={step.id}>
              <Link href={step.href} className={`${base} text-muted hover:text-fg`}>
                {number}
                {step.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
