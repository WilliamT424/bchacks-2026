// The test-drive camera preview (issue #170): it shows a fake stream, always lets go of the camera, and says
// why when there is none.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CameraPreview } from "@/app/appraisal/[id]/drive/CameraPreview";

function fakeStream() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
  return { stream, track };
}

function installCamera(getUserMedia: () => Promise<MediaStream>) {
  const spy = vi.fn(getUserMedia);
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: spy }, configurable: true });
  return spy;
}

const press = (name: RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

describe("CameraPreview", () => {
  it("asks for the camera only when tapped, without sound, and turns it off again", async () => {
    const { stream, track } = fakeStream();
    const getUserMedia = installCamera(async () => stream);
    render(<CameraPreview />);
    expect(getUserMedia).not.toHaveBeenCalled();

    await press(/show camera/i);
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: "environment" } }, audio: false });
    expect(screen.getByLabelText("Camera preview")).toHaveProperty("srcObject", stream);

    await press(/turn off camera/i);
    expect(track.stop).toHaveBeenCalled();
    expect(screen.queryByLabelText("Camera preview")).toBeNull();
  });

  it("lets go of the camera when the page is left, even if it arrives late", async () => {
    const first = fakeStream();
    installCamera(async () => first.stream);
    const open = render(<CameraPreview />);
    await press(/show camera/i);
    open.unmount();
    expect(first.track.stop).toHaveBeenCalled();

    const late = fakeStream();
    let arrive!: (stream: MediaStream) => void;
    installCamera(() => new Promise((resolve) => (arrive = resolve)));
    const waiting = render(<CameraPreview />);
    await press(/show camera/i);
    waiting.unmount();
    await act(async () => arrive(late.stream));
    expect(late.track.stop).toHaveBeenCalled();
  });

  it.each([
    ["NotAllowedError", /wasn't allowed/],
    ["NotFoundError", /no camera was found/i],
    ["NotReadableError", /didn't start/],
  ])("explains %s and offers another try", async (name, message) => {
    installCamera(() => Promise.reject(new DOMException("nope", name)));
    render(<CameraPreview />);
    await press(/show camera/i);
    expect(screen.getByRole("alert").textContent).toMatch(message);
    expect(screen.getByRole("button", { name: /show camera/i })).toHaveProperty("disabled", false);
  });

  it("says so when the page has no camera access at all", async () => {
    render(<CameraPreview />);
    await press(/show camera/i);
    expect(screen.getByRole("alert").textContent).toMatch(/HTTPS/);
  });

  it("notices a camera that disconnects", async () => {
    const { stream, track } = fakeStream();
    installCamera(async () => stream);
    render(<CameraPreview />);
    await press(/show camera/i);
    await act(async () => void track.dispatchEvent(new Event("ended")));
    expect(screen.getByRole("alert").textContent).toMatch(/stopped/);
    expect(screen.queryByLabelText("Camera preview")).toBeNull();
  });
});
