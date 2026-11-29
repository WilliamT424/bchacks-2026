// @vitest-environment node
// Protects POST /api/odometer-photo (issue #52) in mock mode: a suggestion to confirm, never saved, the
// privacy reminder, body validation and the PIN.

import { afterEach, describe, expect, it } from "vitest";
import { POST as photoRoute } from "@/app/api/odometer-photo/route";
import { config } from "@/lib/config";
import { noParams, readBody, request } from "../helpers/api";

afterEach(() => {
  config.APP_PIN = undefined;
});

const image = "iVBORw0KGgo" + "A".repeat(200);
const post = (body: unknown, headers: Record<string, string> = {}) => photoRoute(request("POST", "/api/odometer-photo", body, headers), noParams);

describe("POST /api/odometer-photo", () => {
  it("returns a reading to confirm, with the privacy reminder", async () => {
    const res = await post({ image, mediaType: "image/png" });
    expect(res.status).toBe(200);
    const body = await readBody<{ source: string; suggestion: { km: number }; notice: string; privacy: string }>(res);
    expect(body.source).toBe("mock");
    expect(body.suggestion.km).toBe(180890);
    expect(body.notice).toMatch(/Check the number/);
    expect(body.privacy).toMatch(/Frame only the dashboard/);
  });

  it("rejects a data: URL, an unsupported type, a missing image and a missing PIN", async () => {
    expect((await post({ image: `data:image/png;base64,${image}`, mediaType: "image/png" })).status).toBe(400);
    expect((await post({ image, mediaType: "image/gif" })).status).toBe(400);
    expect((await post({ mediaType: "image/png" })).status).toBe(400);
    config.APP_PIN = "4321";
    expect((await post({ image, mediaType: "image/png" })).status).toBe(401);
    expect((await post({ image, mediaType: "image/png" }, { "x-app-pin": "4321" })).status).toBe(200);
  });
});
