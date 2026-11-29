// Kiosk mode (issue #119): it survives a reload, hides history, goes back after a hand-over, and needs the PIN to leave.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/api", () => ({ api: vi.fn(), asFailure: (e: Error) => e }));
vi.mock("next/navigation", () => ({ usePathname: () => "/appraisal/a1/findings", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { api } = await import("@/components/api");
const { closeAppraisal, handedOver, isClosed, setKiosk } = await import("@/components/kiosk");
const { DIM_AFTER_MS, KioskGuard, RETURN_SECONDS } = await import("@/components/KioskGuard");
const { default: SettingsPage } = await import("@/app/settings/page");
const { default: Home } = await import("@/app/page");

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
  vi.mocked(api).mockReset();
});

const pinServer = (right: string) =>
  vi.mocked(api).mockImplementation(async (path: string, method?: string, body?: unknown) => {
    if (path === "/pin" && method === "POST" && (body as { pin: string }).pin !== right) throw new Error("Wrong PIN.");
    return { required: true } as never;
  });

const enterPin = async (pin: string, button: string) => {
  fireEvent.change(screen.getByLabelText("PIN"), { target: { value: pin } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: button }));
  });
};

describe("kiosk mode", () => {
  it("is still on after a reload, and the start screen has no history", () => {
    setKiosk(true);
    render(<Home />);
    expect(screen.getByRole("button", { name: "Start check-in" })).toBeTruthy();
    expect(screen.queryByText(/appraisals|Recent/)).toBeNull();
  });

  it("needs the right PIN before settings, and so before turning off", async () => {
    pinServer("4321");
    setKiosk(true);
    render(<SettingsPage />);
    expect(screen.queryByRole("button", { name: "Turn off kiosk mode" })).toBeNull();
    await enterPin("1111", "Open settings");
    expect(screen.getByText("Wrong PIN.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Turn off kiosk mode" })).toBeNull();
    await enterPin("4321", "Open settings");
    fireEvent.click(screen.getByRole("button", { name: "Turn off kiosk mode" }));
    expect(localStorage.getItem("kiosk")).toBeNull();
  });

  it("counts down after a report is handed over, and dims when left alone", () => {
    vi.useFakeTimers();
    setKiosk(true);
    render(<KioskGuard />);
    act(() => handedOver());
    expect(screen.getByRole("timer").textContent).toBe(`Back to the start in ${RETURN_SECONDS} s`);
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByRole("timer").textContent).toBe(`Back to the start in ${RETURN_SECONDS - 1} s`);
    fireEvent.click(screen.getByRole("button", { name: "More time" }));
    expect(screen.getByRole("timer").textContent).toBe(`Back to the start in ${RETURN_SECONDS} s`);
    cleanup();

    render(<KioskGuard />);
    act(() => void vi.advanceTimersByTime(DIM_AFTER_MS));
    fireEvent.click(screen.getByRole("button", { name: "Wake the screen" }));
    expect(screen.queryByRole("button", { name: "Wake the screen" })).toBeNull();
  });

  it("remembers a handed-over appraisal so Back can't reopen it, until kiosk mode is off", () => {
    setKiosk(true);
    closeAppraisal("/appraisal/a1/findings");
    expect(isClosed("/appraisal/a1/estimate")).toBe(true);
    expect(isClosed("/appraisal/b2/findings")).toBe(false);
    setKiosk(false);
    expect(isClosed("/appraisal/a1/findings")).toBe(false);
  });

  it("does nothing on a normal phone", () => {
    render(<KioskGuard />);
    act(() => handedOver());
    expect(screen.queryByRole("timer")).toBeNull();
  });
});
