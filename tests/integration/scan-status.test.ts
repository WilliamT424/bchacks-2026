// @vitest-environment node
// Protects the scanning / scan_failed statuses: PUT /api/appraisals/:id/scan-status stores and clears the
// phone's error, GET returns it, a good scan clears it, the demo failed-scan scenario uses it, and an
// older database file gets the new column on open.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/appraisals/route";
import { GET as getRoute } from "@/app/api/appraisals/[id]/route";
import { PUT as scanRoute } from "@/app/api/appraisals/[id]/scan/route";
import { PUT as statusRoute } from "@/app/api/appraisals/[id]/scan-status/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { config } from "@/lib/config";
import { closeDb, openDb } from "@/lib/db/client";
import heroScan from "../fixtures/scans/cleared-jetta.json";
import { ctx, noParams, readBody, request } from "../helpers/api";

type Appraisal = { status: string; scanError: { code: string; message: string; step?: string; at: string } | null };

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

async function draft(): Promise<string> {
  return (await readBody<{ id: string }>(await createRoute(request("POST", "/api/appraisals", { userOdometerKm: 180890 }), noParams))).id;
}
const get = async (id: string) => readBody<Appraisal>(await getRoute(request("GET", `/api/appraisals/${id}`), ctx({ id })));
const setStatus = (id: string, body: unknown, headers: Record<string, string> = {}) =>
  statusRoute(request("PUT", `/api/appraisals/${id}/scan-status`, body, headers), ctx({ id }));

describe("PUT /api/appraisals/:id/scan-status", () => {
  it("cancelled puts the status back to what is stored (issue #134)", async () => {
    const id = await draft();
    await setStatus(id, { status: "scanning" });
    await setStatus(id, { status: "cancelled" });
    expect(await get(id)).toMatchObject({ status: "draft", scanError: null });

    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    await setStatus(id, { status: "scanning" });
    await setStatus(id, { status: "cancelled" });
    expect((await get(id)).status).toBe("scanned");
  });

  it("scanning → scan_failed with the phone's error → scanned after a good scan", async () => {
    const id = await draft();
    expect((await get(id)).scanError).toBeNull();

    const scanning = await setStatus(id, { status: "scanning" });
    expect(scanning.status).toBe(200);
    expect(await readBody(scanning)).toEqual({ id, status: "scanning", scanError: null });
    expect(await get(id)).toMatchObject({ status: "scanning", scanError: null });

    const error = { code: "car_not_responding", message: "The car isn't answering.", step: "handshake" };
    const failed = await readBody<Appraisal>(await setStatus(id, { status: "scan_failed", error }));
    expect(failed).toMatchObject({ status: "scan_failed", scanError: error });
    expect(Date.parse(failed.scanError!.at)).not.toBeNaN();
    expect(await get(id)).toMatchObject({ status: "scan_failed", scanError: error });

    await setStatus(id, { status: "scanning" });
    expect((await get(id)).scanError).toBeNull();

    await setStatus(id, { status: "scan_failed", error });
    await scanRoute(request("PUT", `/api/appraisals/${id}/scan`, heroScan), ctx({ id }));
    expect(await get(id)).toMatchObject({ status: "scanned", scanError: null });
  });

  it("stores a generic error when the phone sends none", async () => {
    const id = await draft();
    expect(await readBody(await setStatus(id, { status: "scan_failed" }))).toMatchObject({ scanError: { code: "scan_failed", message: "The scan didn't finish." } });
  });

  it("validates the body, 404s unknown appraisals and is PIN-gated", async () => {
    const id = await draft();
    expect((await setStatus(id, { status: "scanned" })).status).toBe(400);
    expect((await setStatus(id, { status: "scan_failed", error: { code: "" } })).status).toBe(400);
    expect((await setStatus("missing", { status: "scanning" })).status).toBe(404);
    config.APP_PIN = "4321";
    expect((await setStatus(id, { status: "scanning" })).status).toBe(401);
    expect((await setStatus(id, { status: "scanning" }, { "x-app-pin": "4321" })).status).toBe(200);
  });
});

describe("demo failed-scan", () => {
  it("creates a scan_failed appraisal with the scenario's error", async () => {
    const res = await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "failed-scan" }), noParams);
    expect(res.status).toBe(201);
    const { id, status } = await readBody<{ id: string; status: string }>(res);
    expect(status).toBe("scan_failed");
    expect(await get(id)).toMatchObject({ status: "scan_failed", scenarioId: "failed-scan", scan: null, scanError: { code: "car_not_responding", step: "handshake" } });
  });
});

describe("older database files", () => {
  it("get the scan_error_json column when opened", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tit-db-"));
    const file = path.join(dir, "old.db");
    const old = new Database(file);
    old.exec(
      "CREATE TABLE appraisals (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, status TEXT NOT NULL, customer_first_name TEXT NULL, user_odometer_km REAL NOT NULL, base_value_cents INTEGER NULL, region TEXT NOT NULL, vehicle_json TEXT NULL, scan_json TEXT NULL, redflags_json TEXT NULL, recalls_json TEXT NULL, diagnosis_json TEXT NULL, parts_json TEXT NULL, estimate_json TEXT NULL, selected_causes_json TEXT NULL, order_json TEXT NULL, scenario_id TEXT NULL)",
    );
    old.close();
    const { sqlite } = openDb(file);
    const columns = (sqlite.prepare("PRAGMA table_info(appraisals)").all() as Array<{ name: string }>).map((c) => c.name);
    expect(columns).toContain("scan_error_json");
    sqlite.close();
    // Opening again is a no-op.
    openDb(file).sqlite.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
