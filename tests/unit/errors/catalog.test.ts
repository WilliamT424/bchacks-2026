// @vitest-environment node
// Protects the error catalog: complete entries, the OBD error classes and Web Bluetooth exceptions map to
// catalog codes, demo fixtures use catalog codes and copy, and every API route builds its errors from
// the catalog (no hand-made codes or statuses).

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getDemoScenario } from "@/lib/demo";
import { codeForError, ERROR_CATALOG, ERROR_CODES, errorEntry, isErrorCode, scanErrorFor } from "@/lib/errors/catalog";
import * as obd from "@/lib/obd/errors";

const root = process.cwd();
function filesUnder(rel: string): string[] {
  const abs = path.join(root, rel);
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(path.join(rel, e.name)) : [path.join(abs, e.name)]));
}

describe("catalog entries", () => {
  it.each(ERROR_CODES)("%s has a status, a neutral message and an action", (code) => {
    const e = errorEntry(code);
    expect(code).toMatch(/^[a-z][a-z_]+$/);
    expect(e.status === null || (e.status >= 400 && e.status < 600)).toBe(true);
    expect(e.message).toMatch(/^[A-Z].*[.]$/);
    expect(e.action).toMatch(/^[A-Z].*[.]$/);
    expect(e.message + e.action).not.toMatch(/\b(you|your) (lied|did)\b/i);
  });

  it("covers the server, scan, Bluetooth and report cases the frontend needs", () => {
    for (const code of [
      "invalid_request",
      "not_found",
      "internal_error",
      "bluetooth_unsupported",
      "picker_cancelled",
      "adapter_not_found",
      "car_not_responding",
      "disconnected",
      "unsupported_protocol",
      "vin_unreadable",
      "scan_timeout",
      "scan_incomplete",
      "report_generation_failed",
      "report_verification_failed",
      "report_modified",
      "report_unverifiable",
    ]) {
      expect(isErrorCode(code), code).toBe(true);
    }
    expect(isErrorCode("nope")).toBe(false);
    expect(ERROR_CATALOG.car_not_responding.status).toBeNull();
    expect(ERROR_CATALOG.report_generation_failed.status).toBe(500);
  });
});

describe("OBD errors and Web Bluetooth exceptions", () => {
  const classes = Object.entries(obd).filter(([name]) => name.endsWith("Error") && name !== "ObdError") as Array<[string, new (...args: never[]) => Error]>;

  it("every OBD error class maps to exactly one catalog entry", () => {
    expect(classes.length).toBeGreaterThan(5);
    for (const [name] of classes) {
      const owners = ERROR_CODES.filter((c) => (errorEntry(c).obdErrors ?? []).includes(name));
      expect(owners, name).toHaveLength(1);
    }
    const listed = ERROR_CODES.flatMap((c) => errorEntry(c).obdErrors ?? []);
    for (const name of listed) expect(classes.map(([n]) => n), name).toContain(name);
  });

  it("reuses the OBD classes' default messages", () => {
    const withDefaults: Array<[Error, string]> = [
      [new obd.CarNotRespondingError(), "car_not_responding"],
      [new obd.BusError(), "bus_error"],
      [new obd.TimeoutError(), "scan_timeout"],
      [new obd.DisconnectedError(), "disconnected"],
    ];
    for (const [err, code] of withDefaults) {
      expect(codeForError(err)).toBe(code);
      expect(err.message.startsWith(ERROR_CATALOG[code as keyof typeof ERROR_CATALOG].message), code).toBe(true);
    }
    expect(codeForError(new obd.NegativeResponseError(0x0a, 0x11))).toBe("data_unsupported");
    expect(codeForError(new obd.ForbiddenCommandError("04"))).toBe("command_blocked");
  });

  it("maps Web Bluetooth DOMExceptions by name, anything else to scan_failed", () => {
    expect(codeForError(new DOMException("User cancelled the requestDevice() chooser.", "NotFoundError"))).toBe("picker_cancelled");
    expect(codeForError(new DOMException("x", "SecurityError"))).toBe("insecure_context");
    expect(codeForError(new DOMException("GATT Server is disconnected.", "NetworkError"))).toBe("disconnected");
    expect(codeForError(new Error("??"))).toBe("scan_failed");
    expect(codeForError("not an error")).toBe("scan_failed");
    expect(scanErrorFor(new obd.AdapterNotFoundError("no banner"))).toEqual({
      code: "adapter_not_found",
      message: ERROR_CATALOG.adapter_not_found.message,
      action: ERROR_CATALOG.adapter_not_found.action,
    });
  });
});

describe("demo fixtures use catalog codes and copy", () => {
  it("failed-scan reports car_not_responding with the catalog's message and action", () => {
    const { error } = getDemoScenario("failed-scan")!.failure!;
    expect(error).toEqual({ code: "car_not_responding", message: ERROR_CATALOG.car_not_responding.message, action: ERROR_CATALOG.car_not_responding.action });
  });

  it("incomplete-scan's errors are catalog codes with the catalog's messages", () => {
    for (const e of getDemoScenario("incomplete-scan")!.scan!.errors) {
      expect(isErrorCode(e.code), e.code).toBe(true);
      expect(e.message).toBe(ERROR_CATALOG[e.code as keyof typeof ERROR_CATALOG].message);
    }
  });
});

describe("API routes build errors from the catalog", () => {
  const routeFiles = filesUnder("src/app/api").filter((f) => f.endsWith(".ts"));

  it("no route makes its own ApiError or error body", () => {
    expect(routeFiles.length).toBeGreaterThan(20);
    for (const file of routeFiles) {
      const rel = path.relative(root, file);
      const text = fs.readFileSync(file, "utf8");
      if (!rel.endsWith(path.join("_lib", "http.ts"))) expect(text, rel).not.toMatch(/new ApiError\(/);
      expect(text, rel).not.toMatch(/error:\s*\{\s*code:\s*["']/);
    }
  });

  it("every apiError() code is in the catalog and has an HTTP status", () => {
    const used = new Set<string>();
    for (const file of routeFiles) {
      for (const m of fs.readFileSync(file, "utf8").matchAll(/(?:apiError|orFail)\("([a-z_]+)"/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(10);
    for (const code of used) {
      expect(isErrorCode(code), code).toBe(true);
      expect(ERROR_CATALOG[code as keyof typeof ERROR_CATALOG].status, code).not.toBeNull();
    }
  });
});
