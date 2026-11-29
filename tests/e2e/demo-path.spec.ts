// Protects the demo: home → demo car → findings → likely repairs → estimate → signed report → Verified.
import { expect, test } from "@playwright/test";

test("demo car through to a verified signed report", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  // The record list loads from an effect, so once this is gone the buttons respond to clicks.
  await expect(page.getByText("Loading appraisals…")).toBeHidden();
  await page.getByRole("button", { name: "Try the demo car" }).click();

  // Findings
  await expect(page).toHaveURL(/\/appraisal\/[^/]+\/findings$/);
  await expect(page.getByRole("heading", { level: 1, name: /Volkswagen Jetta/ })).toBeVisible();
  await expect(page.getByText("Demo data, not a real vehicle.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Red flags" })).toBeVisible();
  await expect(page.getByText("P0420").first()).toBeVisible();

  // Likely repairs
  await page.getByRole("link", { name: "Repairs & parts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Likely repairs" })).toBeVisible();
  await expect(page.getByText(/catalytic/i).first()).toBeVisible();

  // Estimate
  await page.getByRole("link", { name: "Review estimate" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Repair estimate" })).toBeVisible();
  const cost = page.getByRole("region", { name: "Expected repair cost" });
  await expect(cost.getByText(/^Low .*\d/)).toBeVisible();
  await expect(cost.getByText(/^High .*\d/)).toBeVisible();

  // Share is a screen of its own (#151)
  await page.getByRole("navigation", { name: "Appraisal steps" }).getByRole("link", { name: /Share/ }).click();
  await expect(page).toHaveURL(/\/share$/);
  await expect(page.getByRole("heading", { level: 1, name: "Share" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share with customer" })).toBeVisible();

  // Signed report, back on findings by way of the step bar
  await page.getByRole("navigation", { name: "Appraisal steps" }).getByRole("link", { name: /Findings/ }).click();
  await page.getByRole("button", { name: "Create signed report" }).click();
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy for your listing" })).toBeVisible();
  await page.getByRole("link", { name: "Open verify page" }).click();

  // Verify
  await expect(page).toHaveURL(/\/verify\/[^/]+$/);
  await expect(page.getByRole("status").filter({ hasText: "Verified: unchanged since the scan" })).toBeVisible();
  await expect(page.getByText("Checked by your device and by the server.")).toBeVisible();
  await expect(page.getByText(/^Read-only scan:/)).toBeVisible();

  expect(pageErrors).toEqual([]);
});
