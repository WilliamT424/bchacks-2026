"use client";
// One live handover session as both phones show it (issue #162). It only looks live while the server keeps
// saying so: missed answers hide the check code.
import { CircleDashed, CircleOff, Radio, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { handoverScreen, POLL_MS, type HandoverAnswer, type HandoverScreen } from "@/lib/report/handoverView";
import { api } from "./api";
import { Field, Loading, Notice, Panel, tintedButton, VinDisplay } from "./ui";
import { useWakeLock } from "./useWakeLock";

type Heard = { answer: HandoverAnswer; sentAt: number };

function useHandover(sessionId: string): { screen: HandoverScreen; answer: HandoverAnswer | null; secondsLeft: number } {
  const [heard, setHeard] = useState<Heard | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const done = heard !== null && heard.answer.state !== "live";

  useEffect(() => {
    if (done) return;
    let cancelled = false;
    const ask = () => {
      const sentAt = Date.now();
      api<HandoverAnswer>(`/handover/${encodeURIComponent(sessionId)}`)
        .then((answer) => {
          if (cancelled) return;
          // A slow answer must not replace a newer one.
          setHeard((last) => (last && last.sentAt > sentAt ? last : { answer, sentAt }));
          setNow(Date.now());
        })
        .catch(() => {}); // the answer we have goes stale on its own
    };
    ask();
    const poll = setInterval(ask, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelled = true;
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [sessionId, done]);

  const age = heard ? Math.max(0, now - heard.sentAt) : 0;
  const answer = heard?.answer ?? null;
  const secondsLeft = answer?.state === "live" ? Math.max(0, answer.secondsLeft - Math.floor(age / 1000)) : 0;
  return { screen: handoverScreen(answer, age), answer, secondsLeft };
}

const OVER = {
  unconfirmed: { Icon: WifiOff, title: "Can't confirm this session", text: "No recent answer from the server. Check the connection. The check code comes back when it answers." },
  ended: { Icon: CircleOff, title: "Session ended", text: "This is no longer a live check. Start a new one from the scanning phone." },
  expired: { Icon: CircleDashed, title: "Session expired", text: "This is no longer a live check. Start a new one from the scanning phone." },
  not_found: { Icon: CircleOff, title: "No such session", text: "It may be over, or the server restarted. Start a new one from the scanning phone." },
} as const;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function LiveHandover({ sessionId, reportLink = false }: { sessionId: string; reportLink?: boolean }) {
  const { screen, answer, secondsLeft } = useHandover(sessionId);
  useWakeLock(screen === "live");

  if (screen === "checking") return <Loading label="Opening the live session…" />;
  if (screen !== "live" || answer?.state !== "live") {
    const { Icon, title, text } = OVER[screen === "live" ? "unconfirmed" : screen];
    return (
      <div role="status" className="flex flex-col items-center rounded-lg bg-surface px-6 py-8 text-center">
        <Icon size={56} strokeWidth={1.6} aria-hidden className="text-warn" />
        <p className="mt-4 text-title2 text-display text-balance">{title}</p>
        <p className="mt-2 max-w-sm text-[15px] leading-5 text-muted">{text}</p>
      </div>
    );
  }

  const { summary, code } = answer;
  const { complete, total, notFinished } = summary.selfTests;
  return (
    <>
      <div className="rounded-lg bg-surface px-6 py-6 text-center">
        <p className="flex items-center justify-center gap-1.5 text-[15px] font-semibold text-ok">
          <Radio size={18} aria-hidden />
          Live session
        </p>
        <p className="mt-3 text-[13px] text-muted">Session check code</p>
        <p translate="no" className="tnum font-mono-code text-[44px] font-semibold leading-[52px] tracking-[0.08em]">
          {code.slice(0, 3)} {code.slice(3)}
        </p>
        <p className="tnum mt-2 text-[13px] text-muted">Ends in {clock(secondsLeft)}</p>
      </div>

      {summary.demo && <Notice tone="warn">Demo data: a synthetic scan of a demo car, not a real vehicle.</Notice>}

      <Panel
        title={summary.vehicle ?? "Vehicle not identified"}
        note="Matching codes mean both phones are in the same session. They don't show which car is in front of you or what condition it is in. Compare the VIN with the car."
        flush
      >
        <dl className="ios-rows">
          <Field label="VIN read from the car" value={summary.vin ? <VinDisplay vin={summary.vin} /> : "Not reported"} />
          <Field label="Scanned" value={new Date(summary.scannedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} />
          <Field label="Self-tests" value={total ? `${complete} of ${total} finished` : "Not reported"} />
          {notFinished.length > 0 && <Field label="Not finished" value={notFinished.join(", ")} />}
          <Field label="Scan" value={summary.scanComplete ? "Complete" : "Incomplete: some checks did not run"} />
        </dl>
      </Panel>

      {reportLink && (
        <Link href={`/verify/${answer.reportId}`} className={`${tintedButton} w-full`}>
          Open the full signed report
        </Link>
      )}
    </>
  );
}
