// The status key (issue #167): one explanation per reported status, and nothing when none was reported.
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CodeStatusKey } from "@/components/CodeStatusKey";
import { CODE_STATUS, CODE_STATUS_CAVEAT } from "@/lib/rules/codeStatus";

afterEach(cleanup);

describe("CodeStatusKey", () => {
  it("explains the reported statuses only", () => {
    render(<CodeStatusKey kinds={["pending", "pending"]} />);
    expect(screen.getAllByText(CODE_STATUS.pending.meaning)).toHaveLength(1);
    expect(screen.getByText(CODE_STATUS_CAVEAT)).toBeTruthy();
    expect(screen.queryByText(CODE_STATUS.stored.meaning)).toBeNull();
    expect(screen.queryByText(CODE_STATUS.permanent.meaning)).toBeNull();
  });

  it("shows nothing without a status", () => {
    const { container } = render(<CodeStatusKey kinds={[]} />);
    expect(container.innerHTML).toBe("");
  });
});
