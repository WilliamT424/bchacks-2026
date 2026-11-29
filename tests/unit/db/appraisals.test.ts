// @vitest-environment node
// Protects the SQLite layer: tables created at startup, ids, JSON columns validated on write and read.

import { beforeEach, describe, expect, it } from "vitest";
import { openDb } from "@/lib/db/client";
import {
  createAppraisal,
  getAppraisal,
  listAppraisals,
  updateAppraisal,
} from "@/lib/db/appraisals";
import { newAppraisalId, newShareToken } from "@/lib/db/ids";
import { decodeJson, decodeJsonLenient, encodeJson, StoredDataError } from "@/lib/db/json";
import { ScanResultSchema, type ScanResult } from "@/lib/scan/types";
import heroScan from "../../fixtures/scans/cleared-jetta.json";

let handle: ReturnType<typeof openDb>;

beforeEach(() => {
  handle = openDb(":memory:");
});

describe("database startup", () => {
  it("creates every table from PLAN.md §17.1, plus signed reports and the chat", () => {
    const names = handle.sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((r) => (r as { name: string }).name);
    // photos: condition photos for signed reports (issue #46).
    expect(names).toEqual(["ai_cache", "appraisals", "chat_messages", "parts_cache", "photos", "recall_cache", "share_tokens", "signed_reports", "vin_cache"]);
  });

  it("is idempotent when the DDL runs twice", () => {
    expect(() => openDb(":memory:")).not.toThrow();
  });
});

describe("ids", () => {
  it("makes 26-char ULID-style appraisal ids that sort by time", () => {
    const a = newAppraisalId(1_700_000_000_000);
    const b = newAppraisalId(1_700_000_000_001);
    expect(a).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(a < b).toBe(true);
  });

  it("makes 22-char base64url share tokens (128 bits)", () => {
    const token = newShareToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(newShareToken()).not.toBe(token);
  });
});

describe("appraisals repository", () => {
  it("creates a draft and reads it back", () => {
    const created = createAppraisal({ userOdometerKm: 180890, customerFirstName: "Priya", baseValueCents: 900000 }, "US", handle.db);
    const read = getAppraisal(created.id, handle.db);
    expect(read).toMatchObject({
      status: "draft",
      userOdometerKm: 180890,
      customerFirstName: "Priya",
      baseValueCents: 900000,
      region: "US",
      scan: null,
      vehicle: null,
    });
  });

  it("returns null for an unknown id", () => {
    expect(getAppraisal("nope", handle.db)).toBeNull();
    expect(updateAppraisal("nope", { status: "scanned" }, handle.db)).toBeNull();
  });

  it("lists newest first with summary fields", () => {
    const first = createAppraisal({ userOdometerKm: 1, customerFirstName: "Priya" }, "US", handle.db);
    const second = createAppraisal({ userOdometerKm: 2 }, "US", handle.db);
    // Force distinct timestamps so ordering doesn't depend on clock resolution.
    handle.sqlite.prepare("UPDATE appraisals SET created_at = ? WHERE id = ?").run("2026-01-01T00:00:00.000Z", first.id);
    handle.sqlite.prepare("UPDATE appraisals SET created_at = ? WHERE id = ?").run("2026-01-02T00:00:00.000Z", second.id);
    const list = listAppraisals(50, handle.db);
    expect(list.map((a) => a.id)).toEqual([second.id, first.id]);
    expect(list[0]).toMatchObject({ flagCounts: { high: 0, medium: 0, info: 0 }, dtcCount: 0, vehicle: null, customerFirstName: null });
    // The dealer's own list shows the first name (issue #29).
    expect(list[1].customerFirstName).toBe("Priya");
    expect(listAppraisals(1, handle.db)).toHaveLength(1);
  });

  it("stores the scan inside a schemaVersion envelope and reads it back", () => {
    const a = createAppraisal({ userOdometerKm: 180890 }, "US", handle.db);
    const scan = ScanResultSchema.parse(heroScan);
    const updated = updateAppraisal(a.id, { scan, status: "scanned", scenarioId: "cleared-jetta" }, handle.db);
    expect(updated?.scan?.dtcs[0].code).toBe("P0420");
    expect(updated?.status).toBe("scanned");
    const raw = handle.sqlite.prepare("SELECT scan_json FROM appraisals WHERE id = ?").get(a.id) as { scan_json: string };
    expect(JSON.parse(raw.scan_json).schemaVersion).toBe(1);
    expect(listAppraisals(50, handle.db)[0].dtcCount).toBe(1);
  });

  it("refuses to write an invalid JSON column", () => {
    const a = createAppraisal({ userOdometerKm: 5 }, "US", handle.db);
    const bad = { ...heroScan, dtcs: [{ code: "XYZ" }] } as unknown as ScanResult;
    expect(() => updateAppraisal(a.id, { scan: bad }, handle.db)).toThrow();
    expect(getAppraisal(a.id, handle.db)?.scan).toBeNull();
  });

  it("reads a corrupt stored blob as null instead of crashing", () => {
    const a = createAppraisal({ userOdometerKm: 5 }, "US", handle.db);
    handle.sqlite.prepare("UPDATE appraisals SET scan_json = ? WHERE id = ?").run('{"schemaVersion":1,"data":{"nope":true}}', a.id);
    const original = console.warn;
    console.warn = () => {};
    try {
      expect(getAppraisal(a.id, handle.db)?.scan).toBeNull();
    } finally {
      console.warn = original;
    }
  });
});

describe("JSON codec", () => {
  it("round-trips valid data", () => {
    const text = encodeJson(ScanResultSchema, ScanResultSchema.parse(heroScan));
    expect(decodeJson(ScanResultSchema, text, "t")?.vin.value).toBe("3VWD17AJ9EM359623");
    expect(decodeJson(ScanResultSchema, null, "t")).toBeNull();
  });

  it("rejects unknown schema versions and invalid data on read", () => {
    expect(() => decodeJson(ScanResultSchema, '{"schemaVersion":2,"data":{}}', "t")).toThrow(StoredDataError);
    expect(() => decodeJson(ScanResultSchema, "not json", "t")).toThrow(StoredDataError);
    const original = console.warn;
    console.warn = () => {};
    try {
      expect(decodeJsonLenient(ScanResultSchema, '{"schemaVersion":1,"data":[]}', "t")).toBeNull();
    } finally {
      console.warn = original;
    }
  });
});
