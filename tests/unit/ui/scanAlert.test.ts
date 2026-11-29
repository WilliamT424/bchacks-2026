// Buzz and beep when a scan ends (issue #34): a different pattern for success, partial and failure, sound
// optional, and nothing breaks where the browser has no vibration or audio.
import { describe, expect, it, vi } from "vitest";
import { alertScanDone, TONES, VIBRATION } from "@/components/scanAlert";

function fakeAudio() {
  const oscillators: Array<{ frequency: { value: number }; start: ReturnType<typeof vi.fn> }> = [];
  const ctx = {
    currentTime: 0,
    destination: {},
    createOscillator: () => {
      const osc = { type: "", frequency: { value: 0 }, connect: (n: unknown) => n, start: vi.fn(), stop: vi.fn() };
      oscillators.push(osc);
      return osc;
    },
    createGain: () => ({
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: (n: unknown) => n,
    }),
    close: vi.fn(async () => {}),
  };
  return { ctx: ctx as unknown as AudioContext, oscillators };
}

describe("alertScanDone", () => {
  it("vibrates with a different pattern for each outcome", () => {
    const vibrate = vi.fn<(pattern: number[]) => boolean>(() => true);
    for (const outcome of ["success", "partial", "failure"] as const) alertScanDone(outcome, { env: { vibrate }, sound: false });
    expect(vibrate.mock.calls.map((c) => c[0])).toEqual([VIBRATION.success, VIBRATION.partial, VIBRATION.failure]);
    expect(new Set(Object.values(VIBRATION).map((p) => p.join(","))).size).toBe(3);
  });

  it("plays the outcome's tones unless sound is off", () => {
    const { ctx, oscillators } = fakeAudio();
    alertScanDone("failure", { env: { audioContext: () => ctx } });
    expect(oscillators.map((o) => o.frequency.value)).toEqual(TONES.failure.map(([f]) => f));
    expect(oscillators.every((o) => o.start.mock.calls.length === 1)).toBe(true);

    const second = fakeAudio();
    alertScanDone("success", { env: { audioContext: () => second.ctx }, sound: false });
    expect(second.oscillators).toEqual([]);
  });

  it("does nothing, and never throws, where the browser can't", () => {
    expect(() => alertScanDone("success", { env: {} })).not.toThrow();
    const throwing = {
      vibrate: () => {
        throw new Error("blocked");
      },
      audioContext: () => {
        throw new Error("no audio");
      },
    };
    expect(() => alertScanDone("failure", { env: throwing })).not.toThrow();
  });

  it("works with the real browser globals when they are missing (jsdom has no vibrate)", () => {
    expect(() => alertScanDone("partial", { sound: false })).not.toThrow();
  });
});
