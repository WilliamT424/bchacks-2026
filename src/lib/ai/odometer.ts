// Read the odometer from a dashboard photo (issue #52, PLAN.md §4 P2). Claude vision in AI_MODE=live, a fixed
// demo reading in AI_MODE=mock. The answer is only a suggestion: the screen must show it and let the user
// confirm or correct it before anything is saved. Nothing here writes to the database.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod/v4";
import { config } from "../config";
import { createMessage as sdkCreateMessage, zodTool, type CreateMessage } from "./client";

export const ODOMETER_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type OdometerMediaType = (typeof ODOMETER_MEDIA_TYPES)[number];

const KM_PER_MILE = 1.609344;
const TOOL_NAME = "report_odometer";
const DEFAULT_TIMEOUT_MS = 30_000;

// What the model fills in. `value` is the number exactly as shown, in the unit shown.
export const OdometerReadingSchema = z.object({
  found: z.boolean(),
  value: z.number().nonnegative().max(3_000_000).nullable(),
  unit: z.enum(["km", "mi"]).nullable(),
  confidence: z.enum(["high", "medium", "low"]),
  note: z.string().max(200),
});
export type OdometerReading = z.infer<typeof OdometerReadingSchema>;

export type OdometerSuggestion = {
  source: "ai" | "mock" | "unavailable";
  // null when no reading could be made.
  suggestion: { km: number; shown: number; unit: "km" | "mi"; confidence: "high" | "medium" | "low"; note: string } | null;
  // Always shown with the result.
  notice: string;
};

export const ODOMETER_NOTICES = {
  confirm: "Check this against the dashboard and correct it if needed before saving.",
  mock: "Demo reading: in demo mode the photo isn't sent anywhere. Check the number before saving.",
  unreadable: "The odometer couldn't be read from this photo. Try a closer, sharper photo, or type the reading.",
  unavailable: "Reading photos is offline right now. Type the reading instead.",
} as const;

// Shown before the photo is taken: the photo goes to the AI provider in live mode.
export const ODOMETER_PHOTO_PRIVACY =
  "Frame only the dashboard: in live mode the photo is sent to the AI provider to read the number.";

const SYSTEM_PROMPT = `You read the odometer (total distance) from a photo of a car's instrument cluster.
Call the ${TOOL_NAME} tool once with what you see.
- value: the total odometer number exactly as displayed, without separators. Not the trip meter (often labelled TRIP, A or B), not the range, speed or temperature.
- unit: "km" or "mi" as shown on the display. null if no unit is visible.
- found: false when there is no readable odometer in the photo; value and unit are then null.
- confidence: "low" if digits are blurred, cut off or could be a trip meter.
- note: one short sentence for the user, e.g. which part of the display you read.`;

export function toSuggestion(reading: OdometerReading, unitFallback: "km" | "mi"): OdometerSuggestion["suggestion"] {
  if (!reading.found || reading.value === null) return null;
  const unit = reading.unit ?? unitFallback;
  const km = Math.round(unit === "mi" ? reading.value * KM_PER_MILE : reading.value);
  if (km <= 0) return null;
  return { km, shown: reading.value, unit, confidence: reading.unit ? reading.confidence : "low", note: reading.note };
}

export type ReadOdometerOptions = {
  mode?: "mock" | "live";
  createMessage?: CreateMessage;
  timeoutMs?: number;
  units?: "imperial" | "metric";
};

export async function readOdometerPhoto(
  image: { data: string; mediaType: OdometerMediaType },
  opts: ReadOdometerOptions = {},
): Promise<OdometerSuggestion> {
  const mode = opts.mode ?? config.AI_MODE;
  // A display with no unit label is read in the unit the app is set to.
  const unitFallback = (opts.units ?? config.UNITS) === "imperial" ? "mi" : "km";

  if (mode === "mock") {
    // The hero demo car's reading, so the demo flow lines up with the cleared-jetta scenario.
    return {
      source: "mock",
      suggestion: { km: 180890, shown: 180890, unit: "km", confidence: "high", note: "Demo reading." },
      notice: ODOMETER_NOTICES.mock,
    };
  }

  const create = opts.createMessage ?? sdkCreateMessage;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const tool = zodTool(TOOL_NAME, "Report the odometer reading seen in the photo.", OdometerReadingSchema);
  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: [
        { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
        { type: "text", text: `Read the odometer in this photo and call ${TOOL_NAME}.` },
      ],
    },
  ];

  try {
    // tool_choice "auto": current models reject forced tool choice, so the prompt asks for the call
    // and the code checks that it happened.
    const response = await create(
      { model: config.AI_MODEL_EXTRACT, max_tokens: 2000, system: SYSTEM_PROMPT, tools: [tool], tool_choice: { type: "auto" }, messages },
      { signal: AbortSignal.timeout(timeoutMs), timeoutMs },
    );
    if (response.stop_reason === "refusal") return { source: "unavailable", suggestion: null, notice: ODOMETER_NOTICES.unreadable };
    const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === TOOL_NAME);
    const parsed = toolUse ? OdometerReadingSchema.safeParse(toolUse.input) : null;
    if (!parsed?.success) return { source: "ai", suggestion: null, notice: ODOMETER_NOTICES.unreadable };
    const suggestion = toSuggestion(parsed.data, unitFallback);
    return { source: "ai", suggestion, notice: suggestion ? ODOMETER_NOTICES.confirm : ODOMETER_NOTICES.unreadable };
  } catch (err) {
    console.warn(`[ai] odometer photo request failed: ${err instanceof Error ? err.message : String(err)}`);
    return { source: "unavailable", suggestion: null, notice: ODOMETER_NOTICES.unavailable };
  }
}
