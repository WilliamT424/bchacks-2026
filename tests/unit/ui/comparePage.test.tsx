// The compare page (issue #172): both reports are checked, and an invalid one shows its state and no values.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { signedPayload } from "../../helpers/signedPayload";

vi.mock("@/components/verifyReport", () => ({ verifyReport: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { verifyReport } = await import("@/components/verifyReport");
const { default: ComparePage } = await import("@/app/verify/compare/page");

const GOOD = "aaaaaaaaaaaaaaaaaaaaaa";
const EDITED = "bbbbbbbbbbbbbbbbbbbbbb";

beforeEach(() => {
  vi.mocked(verifyReport).mockImplementation(async (id) =>
    id === GOOD
      ? { verdict: { status: "verified", message: "Unchanged.", action: null }, report: signedPayload(), checkedOnDevice: true }
      : {
          verdict: { status: "modified", message: "The report was changed.", action: null },
          report: signedPayload({ reportId: EDITED, vinFromEcu: "1FTFW1EFXCFA27431" }),
          checkedOnDevice: true,
        },
  );
  window.history.replaceState(null, "", "/verify/compare");
});
afterEach(cleanup);

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("compare page", () => {
  it("shows both signature results and nothing from the report that failed", async () => {
    render(<ComparePage />);
    type("Report A link", `https://example.com/verify/${GOOD}`);
    type("Report B link", EDITED);
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));

    expect(await screen.findByText("Report A: Verified: unchanged since the scan")).toBeTruthy();
    expect(screen.getByText("Report B: Changed: this report was edited after signing")).toBeTruthy();
    expect(screen.getByText("The report was changed. Its details are not shown.")).toBeTruthy();
    expect(screen.getByText("3VWD17AJ9EM359623")).toBeTruthy();
    expect(screen.queryByText("1FTFW1EFXCFA27431")).toBeNull();
    expect(screen.getAllByText("Not available").length).toBeGreaterThan(5);
  });

  it("starts from the two ids in the address", async () => {
    window.history.replaceState(null, "", `/verify/compare?a=${GOOD}&b=${EDITED}`);
    render(<ComparePage />);
    expect(await screen.findByText("Report A: Verified: unchanged since the scan")).toBeTruthy();
  });

  it("asks for report links when what was pasted is something else", () => {
    render(<ComparePage />);
    type("Report A link", "hello");
    type("Report B link", GOOD);
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    expect(screen.getByRole("alert").textContent).toContain("/verify/");
    expect(verifyReport).not.toHaveBeenCalledWith("hello");
  });
});
