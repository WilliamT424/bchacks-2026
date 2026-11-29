// The fault code reference opens without a connection (issue #171); other pages say they need one.
import { expect, test } from "@playwright/test";

test("the saved reference opens offline and other pages don't pretend to", async ({ page, context }) => {
  await page.goto("/settings");
  // The worker has saved the reference once it controls the page.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

  await context.setOffline(true);
  await page.goto("/reference");
  await expect(page.getByRole("status").filter({ hasText: "Can't reach the server" })).toBeVisible();
  await page.getByLabel("Search codes").fill("P0420");
  await expect(page.getByText("Catalytic converter efficiency below normal", { exact: true })).toBeVisible();

  await page.goto("/verify/anything");
  await expect(page.getByText("This page needs a connection.")).toBeVisible();

  await context.setOffline(false);
  await page.goto("/reference");
  await expect(page.getByRole("heading", { name: "Fault codes" })).toBeVisible();
  await expect(page.getByText("Can't reach the server")).toBeHidden();
});
