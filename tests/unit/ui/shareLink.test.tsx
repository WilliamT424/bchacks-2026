// Share and Copy link for report links (#37).
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canUseShareMenu, ShareLinkButtons } from "@/components/ShareLinkButtons";
import { ShareReport } from "@/components/ShareReport";

const URL = "https://example.test/r/abc123";

function setNavigator(name: "share" | "clipboard", value: unknown) {
  Object.defineProperty(window.navigator, name, { value, configurable: true, writable: true });
}

const offline = globalThis.fetch;

afterEach(() => {
  cleanup();
  setNavigator("share", undefined);
  setNavigator("clipboard", undefined);
  globalThis.fetch = offline;
  vi.restoreAllMocks();
});

describe("canUseShareMenu", () => {
  it("is true only when navigator.share is a function", () => {
    expect(canUseShareMenu(undefined)).toBe(false);
    expect(canUseShareMenu({})).toBe(false);
    expect(canUseShareMenu({ share: true })).toBe(false);
    expect(canUseShareMenu({ share: () => undefined })).toBe(true);
  });
});

describe("ShareLinkButtons", () => {
  it("shows only Copy link when the phone has no share menu (plain HTTP)", () => {
    render(<ShareLinkButtons url={URL} title="Report" />);
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
  });

  it("opens the share menu with the link filled in", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNavigator("share", share);
    render(<ShareLinkButtons url={URL} title="Report" text="Here it is:" />);
    fireEvent.click(await screen.findByRole("button", { name: "Share" }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: "Report", text: "Here it is:", url: URL }));
  });

  it("does nothing when the share menu is closed", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNavigator("share", vi.fn().mockRejectedValue(Object.assign(new Error("cancelled"), { name: "AbortError" })));
    setNavigator("clipboard", { writeText });
    render(<ShareLinkButtons url={URL} title="Report" />);
    fireEvent.click(await screen.findByRole("button", { name: "Share" }));
    await waitFor(() => expect(navigator.share).toHaveBeenCalled());
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByText(/Couldn't copy/)).toBeNull();
  });

  it("copies the link instead when sharing fails", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNavigator("share", vi.fn().mockRejectedValue(new Error("NotAllowedError")));
    setNavigator("clipboard", { writeText });
    render(<ShareLinkButtons url={URL} title="Report" />);
    fireEvent.click(await screen.findByRole("button", { name: "Share" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(URL);
  });

  it("copies the link", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setNavigator("clipboard", { writeText });
    render(<ShareLinkButtons url={URL} title="Report" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeTruthy();
    expect(screen.getByText("Link copied")).toBeTruthy();
  });

  it("says so when the clipboard is blocked, instead of doing nothing", async () => {
    setNavigator("clipboard", { writeText: vi.fn().mockRejectedValue(new Error("blocked")) });
    render(<ShareLinkButtons url={URL} title="Report" />);
    fireEvent.click(screen.getByRole("button", { name: "Copy link" }));
    expect(await screen.findByText(/Couldn't copy on this page/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
  });
});

describe("ShareReport", () => {
  it("offers Share for the customer report link once it is created", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setNavigator("share", share);
    // The panel first asks for a link that is already open, then makes one.
    globalThis.fetch = async (_input, init) =>
      init?.method === "POST"
        ? Response.json({ url: URL, token: "abc123", expiresAt: "2026-12-29T00:00:00.000Z" }, { status: 201 })
        : Response.json({ share: null });
    render(<ShareReport appraisalId="a1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Share with customer" }));
    fireEvent.click(await screen.findByRole("button", { name: "Share" }));
    await waitFor(() => expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: URL })));
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open report" }).getAttribute("href")).toBe("/r/abc123");
  });
});
