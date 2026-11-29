"use client";

// Optional camera preview above the live values on the test-drive screen (issue #170). Preview only: the
// stream goes into a <video> element and nowhere else, so nothing is recorded, saved or sent.
import { Camera, CameraOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { navIconButton, Notice, Panel, tintedButton } from "@/components/ui";

type CameraState = "off" | "starting" | "on" | "denied" | "missing" | "unsupported" | "failed" | "ended";

const PROBLEMS: Partial<Record<CameraState, string>> = {
  denied: "Camera access wasn't allowed. Allow it in the browser's site settings, then try again.",
  missing: "No camera was found on this device.",
  unsupported: "This page can't use the camera. It needs a secure (HTTPS) address and a browser with camera access.",
  failed: "The camera didn't start. Close other apps that are using it, then try again.",
  ended: "The camera stopped. Turn it on again.",
};

function problemFor(error: unknown): CameraState {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  return "failed";
}

const stopTracks = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

export function CameraPreview() {
  const [state, setState] = useState<CameraState>("off");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const current = useRef<MediaStream | null>(null);
  // A new request, a stop or leaving the page outdates an earlier request that is still waiting.
  const request = useRef(0);

  const release = useCallback(() => {
    request.current++;
    if (current.current) stopTracks(current.current);
    current.current = null;
    setStream(null);
  }, []);

  // Leaving the page turns the camera off.
  useEffect(() => release, [release]);

  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);

  async function start() {
    release();
    if (!navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return;
    }
    const id = request.current;
    setState("starting");
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (id !== request.current) {
        stopTracks(next);
        return;
      }
      current.current = next;
      // Fires when the camera is unplugged or taken away, not when we stop it.
      next.getVideoTracks().forEach((track) =>
        track.addEventListener("ended", () => {
          if (current.current !== next) return;
          release();
          setState("ended");
        }),
      );
      setStream(next);
      setState("on");
    } catch (error) {
      if (id === request.current) setState(problemFor(error));
    }
  }

  const problem = PROBLEMS[state];

  return (
    <Panel title="Camera" note="For a passenger, or while parked. Don't use this screen while driving. Camera video is never recorded, saved or sent.">
      {stream && (
        <div className="relative">
          <video
            ref={video}
            autoPlay
            muted
            playsInline
            aria-label="Camera preview"
            // Brings the preview to the top, so the live values below it fit on a phone screen.
            onPlaying={(event) => event.currentTarget.scrollIntoView?.({ block: "start", behavior: "smooth" })}
            className="aspect-video max-h-[34vh] w-full scroll-mt-20 rounded-md bg-surface-2 object-cover"
          />
          <button
            type="button"
            aria-label="Turn off camera"
            className={`${navIconButton} absolute right-2 top-2`}
            onClick={() => {
              release();
              setState("off");
            }}
          >
            <CameraOff size={20} aria-hidden />
          </button>
        </div>
      )}
      {problem && (
        <div className="mb-3">
          <Notice tone="warn" role="alert">
            {problem}
          </Notice>
        </div>
      )}
      {state !== "on" && (
        <button type="button" className={`${tintedButton} w-full`} onClick={start} disabled={state === "starting"}>
          <Camera size={20} aria-hidden />
          {state === "starting" ? "Starting camera…" : "Show camera"}
        </button>
      )}
    </Panel>
  );
}
