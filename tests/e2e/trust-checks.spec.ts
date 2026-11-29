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

test("a demo re-scan lists what changed since the signed report", async ({ page }) => {
  await openDemoCar(page);
  await page.getByRole("button", { name: "Create signed report" }).click();
  await page.getByRole("link", { name: "Open verify page" }).click();
  await page.getByRole("button", { name: "Try a demo re-scan" }).click();
  await expect(page.getByText(/New since the report: P0456/)).toBeVisible();
});

test("scanning again after signing offers a handover check", async ({ page }) => {
  await openDemoCar(page);
  const appraisalId = page.url().split("/").at(-2)!;
  await page.getByRole("button", { name: "Create signed report" }).click();
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  const { scan } = await (await page.request.get("/api/demo/scenarios/cleared-jetta/scan")).json();
  expect((await page.request.put(`/api/appraisals/${appraisalId}/scan`, { data: scan })).ok()).toBe(true);
  await page.reload();
  await page.getByRole("button", { name: /Compare with the report of/ }).click();
  await expect(page.getByText("Same car, and no change in fault codes since the report.")).toBeVisible();
});

test("a condition photo is saved, signed and checked on the verify page", async ({ page }) => {
  await openDemoCar(page);
  // A drawn square stands in for a camera photo.
  const png = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 48 });
    canvas.getContext("2d")!.fillRect(0, 0, 32, 24);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("What it shows").fill("Front bumper");
  await page.getByLabel("Add a photo").setInputFiles({ name: "car.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(page.getByRole("img", { name: "Front bumper" })).toBeVisible();

  await page.getByRole("button", { name: "Create signed report" }).click();
  await page.getByRole("link", { name: "Open verify page" }).click();
  await expect(page.getByRole("img", { name: "Front bumper" })).toBeVisible();
  await expect(page.getByText("Unchanged", { exact: true })).toBeVisible();
});

test("a live handover check shows both phones the same code until it ends", async ({ page, context }) => {
  await openDemoCar(page);
  await page.getByRole("button", { name: "Create signed report" }).click();
  await page.getByRole("link", { name: "Live handover check" }).click();
  await page.getByRole("button", { name: "Start live check" }).click();
  const code = page.getByText(/^\d{3} \d{3}$/);
  await expect(code).toBeVisible();

  const buyer = await context.newPage();
  await buyer.goto((await page.getByRole("link", { name: /\/handover\// }).getAttribute("href"))!);
  await expect(buyer.getByText(await code.innerText())).toBeVisible();
  await expect(buyer.getByText("VIN read from the car")).toBeVisible();

  await page.getByRole("button", { name: "End session" }).click();
  await expect(buyer.getByText("Session ended")).toBeVisible();
  await expect(buyer.getByText(/^\d{3} \d{3}$/)).toBeHidden();
});
