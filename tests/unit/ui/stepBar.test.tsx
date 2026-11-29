// Appraisal step bar (issue #36): which steps are available at each point, where each one goes, and that the
// bar highlights the current step, links the available ones and greys out the rest.
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appraisalSteps, factsFor, NO_FACTS } from "@/components/appraisalSteps";

vi.mock("@/components/api", () => ({ api: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const { api } = await import("@/components/api");
const { StepBar } = await import("@/components/StepBar");

const available = (facts: Parameters<typeof appraisalSteps>[1]) =>
  appraisalSteps("A1", facts)
    .filter((s) => s.available)
    .map((s) => s.id);

afterEach(() => {
  cleanup();
  vi.mocked(api).mockReset();
});

describe("appraisalSteps", () => {
  it("offers only Scan before the car is scanned", () => {
    expect(available(NO_FACTS)).toEqual(["scan"]);
  });

  it("opens findings, repairs and share for a clean car right after the scan", () => {
    const steps = appraisalSteps("A1", { ...NO_FACTS, scanned: true });
    expect(steps.filter((s) => s.available).map((s) => s.id)).toEqual(["scan", "findings", "repairs", "share"]);
    expect(steps.find((s) => s.id === "share")!.href).toBe("/appraisal/A1/findings#share");
  });

  it("waits for the estimate before Estimate and Share, and the order before Order, when there are codes", () => {
    const scanned = { ...NO_FACTS, scanned: true, hasCodes: true };
    expect(available(scanned)).toEqual(["scan", "findings", "repairs"]);
    expect(available({ ...scanned, diagnosed: true, estimated: true })).toEqual(["scan", "findings", "repairs", "estimate", "share"]);
    const all = appraisalSteps("A1", { ...scanned, diagnosed: true, estimated: true, ordered: true });
    expect(all.every((s) => s.available)).toBe(true);
    expect(all.map((s) => s.href)).toEqual([
      "/appraisal/A1/connect",
      "/appraisal/A1/findings",
      "/appraisal/A1/diagnosis",
      "/appraisal/A1/estimate",
      "/appraisal/A1/order",
      "/appraisal/A1/estimate#share",
    ]);
  });

  it("reads the facts from the appraisal", () => {
    expect(factsFor({ scan: { dtcs: [{}] }, diagnosis: {}, estimate: null, order: null })).toEqual({
      scanned: true,
      hasCodes: true,
      diagnosed: true,
      estimated: false,
      ordered: false,
    });
    expect(factsFor({ scan: null, diagnosis: null, estimate: null, order: null })).toEqual(NO_FACTS);
  });
});

describe("StepBar", () => {
  it("highlights the current step, links the available ones and greys out the rest", async () => {
    vi.mocked(api).mockResolvedValue({ scan: { dtcs: [{}] }, diagnosis: {}, estimate: {}, order: null });
    render(<StepBar appraisalId="A1" current="repairs" />);

    await waitFor(() => expect(screen.getByRole("link", { name: /ESTIMATE/ })).toBeTruthy());
    expect(screen.getByText("REPAIRS").closest("[aria-current]")?.getAttribute("aria-current")).toBe("step");
    expect(screen.getByRole("link", { name: /FINDINGS/ }).getAttribute("href")).toBe("/appraisal/A1/findings");
    expect(screen.getByRole("link", { name: /SHARE/ }).getAttribute("href")).toBe("/appraisal/A1/estimate#share");
    expect(screen.queryByRole("link", { name: /ORDER/ })).toBeNull();
    expect(screen.getByText("ORDER").closest("[aria-disabled]")?.getAttribute("aria-disabled")).toBe("true");
    expect(api).toHaveBeenCalledWith("/appraisals/A1");
  });

  it("still shows Scan when the appraisal can't be loaded", async () => {
    vi.mocked(api).mockRejectedValue(new Error("offline"));
    render(<StepBar appraisalId="A1" current="findings" />);
    await waitFor(() => expect(api).toHaveBeenCalled());
    expect(screen.getByRole("link", { name: /SCAN/ }).getAttribute("href")).toBe("/appraisal/A1/connect");
    expect(screen.queryByRole("link", { name: /REPAIRS/ })).toBeNull();
  });
});
