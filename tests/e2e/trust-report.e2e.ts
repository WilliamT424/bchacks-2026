// The trust-report path end to end over HTTP, in demo mode (PLAN.md v2 §6): demo car → red flags → signed
// report → verify by id; a valid copy verifies and an edited copy fails. Screens get their own tests as they land.
import { expect, test } from "@playwright/test";

type Signed = { payload: unknown; signature: string; kid: string };

test("home page loads", async ({ page }) => {
  const res = await page.goto("/");
  expect(res?.ok()).toBe(true);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("hero demo car: red flags, signed report, verified by id", async ({ request }) => {
  const created = await request.post("/api/demo/appraisals", { data: { scenarioId: "cleared-jetta" } });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };

  const appraisal = (await (await request.get(`/api/appraisals/${id}`)).json()) as { redFlags: { id: string }[] };
  expect(appraisal.redFlags.map((f) => f.id)).toEqual(expect.arrayContaining(["RF-CLEARED-RECENT", "RF-PERMANENT-ONLY"]));

  const issued = await request.post(`/api/appraisals/${id}/report`, { data: {} });
  expect(issued.status()).toBe(201);
  const report = (await issued.json()) as { reportId: string; url: string };
  expect(report.url).toContain(`/verify/${report.reportId}`);

  const check = (await (await request.get(`/api/reports/${report.reportId}/verify`)).json()) as { status: string };
  expect(check.status).toBe("verified");
});

test("a valid copy verifies and an edited copy fails", async ({ request }) => {
  const examples = (await (await request.post("/api/demo/report-examples", { data: { scenarioId: "cleared-jetta" } })).json()) as {
    valid: Signed;
    tampered: Signed;
  };
  const valid = (await (await request.post("/api/reports/verify", { data: examples.valid })).json()) as { status: string };
  const edited = (await (await request.post("/api/reports/verify", { data: examples.tampered })).json()) as { status: string };
  expect(valid.status).toBe("verified");
  expect(edited.status).toBe("modified");
});

test("an unknown report id is not found", async ({ request }) => {
  const res = await request.get("/api/reports/does-not-exist-0000000/verify");
  expect(res.status()).toBe(200);
  expect(((await res.json()) as { status: string }).status).toBe("not_found");
});
