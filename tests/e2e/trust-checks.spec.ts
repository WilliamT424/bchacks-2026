// The extra checks a dealer can add to a signed report, on the demo car.
import { expect, test, type Page } from "@playwright/test";

async function openDemoCar(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Loading appraisals…")).toBeHidden();
  await page.getByRole("button", { name: "Try the demo car" }).click();
  await expect(page).toHaveURL(/\/appraisal\/[^/]+\/findings$/);
}

test("a door-label VIN is compared and appears on the verify page", async ({ page }) => {
  await openDemoCar(page);
  await page.getByLabel("VIN on the door label").fill("1HGCM82633A004352");
  await page.getByRole("button", { name: "Compare" }).click();
  await expect(page.getByRole("status").filter({ hasText: "is different from the VIN" })).toBeVisible();

  await page.getByRole("button", { name: "Create signed report" }).click();
  await page.getByRole("link", { name: "Open verify page" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Verified" })).toBeVisible();
  await expect(page.getByText("Different: check the paperwork")).toBeVisible();
});
