import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShareLinkButton } from "@/components/ShareLinkButton";

const props = { url: "https://example.test/r/abc", title: "Report", text: "Here is the report:" };

afterEach(() => {
  cleanup();
  // jsdom has no share menu; drop the one a test added.
  delete (navigator as { share?: unknown }).share;
});

describe("Share link button (#37)", () => {
  it("stays hidden where the browser has no share menu", () => {
    render(<ShareLinkButton {...props} />);
    expect(screen.queryByRole("button", { name: "Share link" })).toBeNull();
  });

  it("opens the share menu with the link filled in", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    render(<ShareLinkButton {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Share link" }));
    expect(share).toHaveBeenCalledWith(props);
  });

  it("ignores the user closing the menu", async () => {
    const share = vi.fn().mockRejectedValue(new DOMException("closed", "AbortError"));
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    render(<ShareLinkButton {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Share link" }));
    await Promise.resolve();
    expect(share).toHaveBeenCalledOnce();
  });
});
