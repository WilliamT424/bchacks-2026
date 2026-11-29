"use client";
// Step bar across the appraisal screens (issue #36): Scan, Findings, Repairs, Estimate, Order, Share.
// Styled as an iOS segmented control (docs/design.md): the current step is the raised segment, steps with
// nothing to show yet are dimmed, and every available step is one tap away. It reads the appraisal itself,
// so a page only says which step it is.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { appraisalSteps, factsFor, NO_FACTS, type StepFacts, type StepId } from "./appraisalSteps";

type AppraisalFacts = Parameters<typeof factsFor>[0];

export function StepBar({ appraisalId, current }: { appraisalId: string; current: StepId }) {
  const [facts, setFacts] = useState<StepFacts>(NO_FACTS);
  const navRef = useRef<HTMLElement>(null);
  const currentRef = useRef<HTMLSpanElement>(null);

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

  // On narrow phones the bar scrolls sideways; centre the current step without scrolling the page.
  useEffect(() => {
    const nav = navRef.current;
    const step = currentRef.current;
    if (nav && step) nav.scrollLeft = step.offsetLeft - (nav.clientWidth - step.clientWidth) / 2;
  }, [current, facts]);

  const steps = appraisalSteps(appraisalId, facts);
  return (
    <nav ref={navRef} aria-label="Appraisal steps" className="relative -mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 print:hidden">
      <ol className="flex min-w-max gap-0.5 rounded-full bg-fill p-0.5 text-[13px] font-semibold">
        {steps.map((step, index) => {
          const isCurrent = step.id === current;
          const base = "flex min-h-11 items-center gap-1.5 rounded-full px-3.5 transition-colors duration-150";
          const number = <span className="tnum opacity-60">{index + 1}</span>;
          if (isCurrent) {
            return (
              <li key={step.id}>
                <span
                  ref={currentRef}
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
