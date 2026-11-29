// Buzz (and beep) when a scan finishes or fails (issue #34): the appraiser is walking around the car, not
// watching the screen. Each outcome has its own vibration pattern and tone, so it can be told apart by feel.
// Browsers without the Vibration or Web Audio API (iPhone Safari has no vibration) just skip that part.
// Never throws: an alert must not break the scan.

export type ScanOutcome = "success" | "partial" | "failure";

// Milliseconds: vibrate, pause, vibrate...
export const VIBRATION: Record<ScanOutcome, number[]> = {
  success: [150],
  partial: [120, 100, 120],
  failure: [400, 150, 400],
};

// Short beeps: frequency (Hz) and length (ms) of each, played one after another.
export const TONES: Record<ScanOutcome, Array<[number, number]>> = {
  success: [[880, 120]],
  partial: [[660, 100], [660, 100]],
  failure: [[330, 220], [220, 260]],
};

type AlertEnv = {
  vibrate?: (pattern: number[]) => boolean;
  audioContext?: () => AudioContext | null;
};

function defaultEnv(): AlertEnv {
  const env: AlertEnv = {};
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") env.vibrate = (p) => navigator.vibrate(p);
  if (typeof window !== "undefined") {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) env.audioContext = () => new Ctor();
  }
  return env;
}

function beep(ctx: AudioContext, tones: Array<[number, number]>): void {
  let at = ctx.currentTime;
  for (const [freq, ms] of tones) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = freq;
    // Quiet, with a short fade so it clicks less.
    gain.gain.setValueAtTime(0.08, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + ms / 1000);
    at += ms / 1000 + 0.06;
  }
  // Free the audio device once the beeps are done.
  setTimeout(() => void ctx.close().catch(() => {}), (at - ctx.currentTime) * 1000 + 100);
}

export function alertScanDone(outcome: ScanOutcome, opts: { sound?: boolean; env?: AlertEnv } = {}): void {
  const env = opts.env ?? defaultEnv();
  try {
    env.vibrate?.(VIBRATION[outcome]);
  } catch {
    // Not allowed right now (for example, no recent tap): skip it.
  }
  if (opts.sound === false || !env.audioContext) return;
  try {
    const ctx = env.audioContext();
    if (ctx) beep(ctx, TONES[outcome]);
  } catch {
    // Audio blocked or unavailable: the vibration (or the screen) is enough.
  }
}
