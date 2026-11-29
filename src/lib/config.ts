import { z } from "zod";

const envSchema = z.object({
  // Modes
  AI_MODE: z.enum(["mock", "live"]).default("mock"),
  NET_MODE: z.enum(["mock", "live"]).default("mock"),
  DEMO_DEFAULT_SCENARIO: z.string().default("cleared-jetta"),

  // Anthropic
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL_DIAGNOSE: z.string().default("claude-sonnet-5-5"),
  AI_MODEL_PARTS: z.string().default("claude-sonnet-5-5"),
  AI_MODEL_EXTRACT: z.string().default("claude-haiku-5-5"),
  // Report explanations and test-drive narration (src/lib/ai/explainReport.ts, narrateDrive.ts).
  AI_MODEL_EXPLAIN: z.string().default("claude-sonnet-5-5"),
  // The chat about one appraisal (src/lib/ai/chat.ts).
  AI_MODEL_CHAT: z.string().default("claude-sonnet-5-5"),
  // The trade-in appraisal skill for the AI's system prompt (docs/ai-skill.md). off = the short v2 prompt.
  AI_SKILL: z.enum(["on", "off"]).default("on"),
  PARTS_MAX_SEARCHES_PER_NEED: z.coerce.number().int().positive().default(4),
  PARTS_MAX_NEEDS_PER_APPRAISAL: z.coerce.number().int().positive().default(8),
  // Web search tool version for the live parts finder. The newer version needs a recent model.
  PARTS_WEB_SEARCH_TOOL: z.enum(["web_search_20260209", "web_search_20250305"]).default("web_search_20260209"),

  // eBay (P1, optional)
  EBAY_CLIENT_ID: z.string().optional(),
  EBAY_CLIENT_SECRET: z.string().optional(),
  EBAY_MARKETPLACE: z.string().default("EBAY_US"),
  EBAY_PARTS_CATEGORY_ID: z.string().optional(),

  // Business defaults
  LABOR_RATE: z.coerce.number().positive().default(150),
  CURRENCY: z.string().default("USD"),
  UNITS: z.enum(["imperial", "metric"]).default("imperial"),
  REGION: z.string().default("US"),
  SHOP_SUPPLIES_PCT: z.coerce.number().min(0).max(100).default(5),
  DIAG_HOURS_PER_UNCONFIRMED: z.coerce.number().positive().default(0.5),
  UNCERTAINTY_RESERVE: z.coerce.number().nonnegative().default(300),
  CLEARED_KM_THRESHOLD: z.coerce.number().positive().default(160),

  // OBD
  OBD_BLE_EXTRA_SERVICES: z.string().optional(),

  // App
  APP_PIN: z.string().optional(),
  SHARE_TTL_DAYS: z.coerce.number().int().positive().default(30),
  DATABASE_PATH: z.string().default("./data/app.db"),
  // ECDSA P-256 private key (PKCS8 PEM) for signed scan reports. Unset: generated once into ./data/.
  REPORT_SIGNING_KEY: z.string().optional(),
});

export type Config = z.infer<typeof envSchema>;

function parseEnv(): Config {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}

export const config: Config = parseEnv();