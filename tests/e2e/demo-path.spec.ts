// Protects the demo: home → demo car → findings → likely repairs → estimate → signed report → Verified.
import { expect, test } from "@playwright/test";

test("demo car through to a verified signed report", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  // The record list loads from an effect, so once this is gone the buttons respond to clicks.
  await expect(page.getByText("LOADING RECORDS...")).toBeHidden();
  await page.getByRole("button", { name: "TRY DEMO CAR" }).click();

  // Findings
  await expect(page).toHaveURL(/\/appraisal\/[^/]+\/findings$/);
  await expect(page.getByRole("heading", { level: 1, name: /Volkswagen Jetta/ })).toBeVisible();
  await expect(page.getByText("Demo data, not a real vehicle.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Red flags" })).toBeVisible();
  await expect(page.getByText("P0420").first()).toBeVisible();

  // Likely repairs
  await page.getByRole("link", { name: /SEE LIKELY REPAIRS/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "LIKELY REPAIRS" })).toBeVisible();
  await expect(page.getByText(/catalytic/i).first()).toBeVisible();

  // Estimate
  await page.getByRole("link", { name: /REVIEW ESTIMATE/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "REPAIR ESTIMATE" })).toBeVisible();
  await expect(page.getByText("EXPECTED REPAIR COST")).toBeVisible();
  await expect(page.getByText(/^Range .*\d.* – .*\d/)).toBeVisible();

  // Signed report
  await page.getByRole("link", { name: /DIAGNOSIS/ }).click();
  await page.getByRole("link", { name: /FINDINGS/ }).click();
  await page.getByRole("button", { name: "CREATE SIGNED REPORT" }).click();
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  await page.getByRole("link", { name: "OPEN VERIFY PAGE" }).click();

  // Verify
  await expect(page).toHaveURL(/\/verify\/[^/]+$/);
  await expect(page.getByRole("status").filter({ hasText: "Verified: unchanged since the scan" })).toBeVisible();
  await expect(page.getByText("Checked by your device and by the server.")).toBeVisible();

  expect(pageErrors).toEqual([]);
});
