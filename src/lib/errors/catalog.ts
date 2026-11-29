// One catalog for every error the app can show (PLAN.md §6, §16.8): server errors returned by the API
// routes as { error: { code, message, action } }, scan and Bluetooth errors the browser raises, and
// signed-report errors. Pure and isomorphic: the browser imports it to show the same copy.
//
// Each entry: `status` is the HTTP status where the error is an API response (null when only the browser
// raises it), `message` is a neutral sentence for the user, `action` is what to do next. `obdErrors` names
// the classes in src/lib/obd/errors.ts that map to the entry; their default messages start with `message`.
// Messages never blame the car's owner or seller (PLAN.md §5).

export type ErrorKind = "server" | "scan" | "report";

type Entry = { kind: ErrorKind; status: number | null; message: string; action: string; obdErrors?: readonly string[] };

export const ERROR_CATALOG = {
  // Server: request problems
  invalid_json: { kind: "server", status: 400, message: "The request body isn't valid JSON.", action: "Send the request again with a JSON body." },
  invalid_request: { kind: "server", status: 400, message: "Some of the data sent isn't valid.", action: "Check the fields and try again." },
  pin_required: { kind: "server", status: 401, message: "Enter the app PIN to use dealer pages.", action: "Enter the PIN, then try again." },
  pin_invalid: { kind: "server", status: 401, message: "That PIN is not right.", action: "Check the PIN and try again." },
  not_found: { kind: "server", status: 404, message: "We couldn't find that.", action: "Go back and open it again from the list." },
  unknown_cause: { kind: "server", status: 400, message: "One of the chosen repairs isn't in the diagnosis.", action: "Reload the diagnosis and choose again." },
  scenario_not_found: { kind: "server", status: 404, message: "There is no demo scenario with that name.", action: "Pick a scenario from the demo list." },
  // Server: steps out of order
  scan_required: { kind: "server", status: 409, message: "Scan the car first.", action: "Connect the adapter and run a scan, or use a demo car." },
  diagnosis_required: { kind: "server", status: 409, message: "Run the diagnosis first.", action: "Open the diagnosis screen and let it finish." },
  signed_report_required: { kind: "server", status: 409, message: "Sign this scan first.", action: "Create a signed report on the findings screen, then start the check." },
  // Server: the AI chat
  chat_rate_limited: { kind: "server", status: 429, message: "That's a lot of questions in a short time.", action: "Wait a minute, then ask again." },
  chat_unavailable: { kind: "server", status: 503, message: "Smart chat is offline right now.", action: "Try again in a minute." },
  // Server: lookups and share links
  vin_not_decoded: { kind: "server", status: 404, message: "We couldn't look up this VIN. Enter the year, make and model.", action: "Enter the year, make and model by hand." },
  lookup_unavailable: { kind: "server", status: 503, message: "Vehicle lookup is offline right now.", action: "Enter the vehicle by hand, or try again later." },
  expired: { kind: "server", status: 410, message: "This report link has expired. Ask the dealer for a new one.", action: "Ask the dealer for a new link." },
  revoked: { kind: "server", status: 410, message: "This report link was turned off by the dealer.", action: "Ask the dealer for a new link." },
  // Server: failures
  stored_data_invalid: { kind: "server", status: 500, message: "Saved data for this appraisal could not be read.", action: "Scan the car again, or start a new appraisal." },
  internal_error: { kind: "server", status: 500, message: "Something went wrong on the server.", action: "Try again. If it keeps happening, restart the app." },

  // Scan and Bluetooth, raised in the browser
  bluetooth_unsupported: { kind: "scan", status: null, message: "This browser can't use Bluetooth.", action: "Open the app in Chrome on Android, or use a demo car." },
  insecure_context: { kind: "scan", status: null, message: "Bluetooth only works over a secure (https) connection.", action: "Open the app from its https address." },
  picker_cancelled: { kind: "scan", status: null, message: "No adapter was chosen.", action: "Tap Connect again and pick the OBD adapter from the list." },
  adapter_not_found: {
    kind: "scan",
    status: null,
    message: "We couldn't find the OBD adapter.",
    action: "Plug the adapter into the port under the dashboard, check its light is on, then try again.",
    obdErrors: ["AdapterNotFoundError"],
  },
  car_not_responding: {
    kind: "scan",
    status: null,
    message: "The car isn't answering.",
    action: "Turn the ignition ON (engine running is best) and try again.",
    obdErrors: ["CarNotRespondingError"],
  },
  bus_error: {
    kind: "scan",
    status: null,
    message: "The adapter can't talk to this car's network.",
    action: "Re-seat the adapter and retry.",
    obdErrors: ["BusError", "BufferFullError", "StoppedError"],
  },
  unsupported_protocol: {
    kind: "scan",
    status: null,
    message: "This car uses a protocol the adapter or the app can't read.",
    action: "Try another adapter, or use a demo car.",
    obdErrors: ["UnsupportedProtocolError"],
  },
  disconnected: {
    kind: "scan",
    status: null,
    message: "Bluetooth connection lost.",
    action: "Keep the phone close to the car and reconnect.",
    obdErrors: ["DisconnectedError"],
  },
  scan_timeout: {
    kind: "scan",
    status: null,
    message: "The adapter stopped responding.",
    action: "Unplug the adapter, plug it back in, and reconnect.",
    obdErrors: ["TimeoutError"],
  },
  vin_unreadable: { kind: "scan", status: null, message: "The car didn't report its VIN.", action: "Type the VIN from the windshield or door sticker, or enter the year, make and model." },
  data_unsupported: {
    kind: "scan",
    status: null,
    message: "This car doesn't report this reading. That's normal for some models.",
    action: "Nothing to do: the rest of the scan still counts.",
    obdErrors: ["NoDataError", "NegativeResponseError", "UnknownCommandError", "MalformedResponseError"],
  },
  scan_incomplete: { kind: "scan", status: null, message: "We couldn't finish every check.", action: "Reconnect and resume to fill in the missing checks." },
  scan_failed: { kind: "scan", status: null, message: "The scan didn't finish.", action: "Check the adapter and the ignition, then try again." },
  command_blocked: {
    kind: "scan",
    status: null,
    message: "The app blocked a command that isn't on its read-only list. Nothing was sent to the car.",
    action: "This is a bug in the app; please report it. The car was not changed.",
    obdErrors: ["ForbiddenCommandError"],
  },

  // Signed reports
  report_generation_failed: { kind: "report", status: 500, message: "We couldn't create the signed report.", action: "Try again. If it keeps failing, check the server's signing key." },
  report_not_found: { kind: "report", status: 404, message: "We couldn't find a report with this ID. Check the link, or scan the QR code again.", action: "Ask for the report link or QR code again." },
  report_modified: {
    kind: "report",
    status: null,
    message: "This copy doesn't match its signature, so it was changed after it was signed.",
    action: "Ask for the original report link or QR code.",
  },
  report_unverifiable: { kind: "report", status: null, message: "We can't check this report's signature.", action: "Open the report from its original link or QR code, or ask the dealer to issue a new one." },
  report_verification_failed: { kind: "report", status: 500, message: "We couldn't check this report right now.", action: "Try again in a moment." },
} as const satisfies Record<string, Entry>;

export type ErrorCode = keyof typeof ERROR_CATALOG;
export type ErrorEntry = Entry & { code: ErrorCode };

export const ERROR_CODES = Object.keys(ERROR_CATALOG) as ErrorCode[];

export function isErrorCode(code: string): code is ErrorCode {
  return Object.prototype.hasOwnProperty.call(ERROR_CATALOG, code);
}

export function errorEntry(code: ErrorCode): ErrorEntry {
  return { code, ...ERROR_CATALOG[code] };
}

// Codes that are API responses (they have an HTTP status).
export type ApiErrorCode = { [K in ErrorCode]: (typeof ERROR_CATALOG)[K]["status"] extends number ? K : never }[ErrorCode];

// Web Bluetooth rejects with DOMExceptions: the chooser closed with nothing picked is NotFoundError, a
// blocked or non-https page is SecurityError, a dropped GATT link is NetworkError.
const DOM_EXCEPTIONS: Record<string, ErrorCode> = {
  NotFoundError: "picker_cancelled",
  SecurityError: "insecure_context",
  NetworkError: "disconnected",
  NotSupportedError: "bluetooth_unsupported",
};

// Maps a thrown error (an OBD error class from src/lib/obd/errors.ts or a Web Bluetooth DOMException) to
// its catalog code, by error name. Anything unknown is a generic scan failure.
export function codeForError(err: unknown): ErrorCode {
  const name = err instanceof Error || (typeof err === "object" && err !== null && "name" in err) ? String((err as { name: unknown }).name) : "";
  for (const code of ERROR_CODES) {
    const entry: Entry = ERROR_CATALOG[code];
    if (entry.obdErrors?.includes(name)) return code;
  }
  return DOM_EXCEPTIONS[name] ?? "scan_failed";
}

// The { code, message, action } a scan error should carry, e.g. for ScanResult.errors or PUT scan-status.
export function scanErrorFor(err: unknown): { code: ErrorCode; message: string; action: string } {
  const code = codeForError(err);
  return { code, message: ERROR_CATALOG[code].message, action: ERROR_CATALOG[code].action };
}
