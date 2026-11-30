import "dotenv/config";
import { z } from "zod";

const bool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? def : ["1", "true", "yes"].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(8080),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),

  // Firebase Admin (Firestore + Auth token verification)
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),

  // Local development fallbacks. Both must be off in production.
  USE_LOCAL_STORE: bool(false),
  ALLOW_DEMO_AUTH: bool(false),

  ADMIN_EMAILS: z.string().default(""),

  // Scrapingdog
  SCRAPINGDOG_API_KEY: z.string().optional(),
  SCRAPINGDOG_CREDIT_CAP: z.coerce.number().default(90),
  SCRAPINGDOG_TIMEOUT_MS: z.coerce.number().default(60000),
  JOB_SEARCH_CACHE_HOURS: z.coerce.number().default(72),

  // OpenAI
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-4.1-mini"),
  OPENAI_DAILY_REQUEST_LIMIT_PER_USER: z.coerce.number().default(60),
});

const parsed = schema.parse(process.env);

const firebaseConfigured = Boolean(
  parsed.FIREBASE_PROJECT_ID && parsed.FIREBASE_CLIENT_EMAIL && parsed.FIREBASE_PRIVATE_KEY,
);

export const env = {
  ...parsed,
  FIREBASE_PRIVATE_KEY: parsed.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  firebaseConfigured,
  // Use the local JSON store when explicitly asked, or when Firebase is not configured in development.
  useLocalStore: parsed.USE_LOCAL_STORE || (!firebaseConfigured && parsed.NODE_ENV !== "production"),
  scrapingdogConfigured: Boolean(parsed.SCRAPINGDOG_API_KEY),
  openaiConfigured: Boolean(parsed.OPENAI_API_KEY),
  adminEmails: parsed.ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  isProd: parsed.NODE_ENV === "production",
};

if (env.isProd && !firebaseConfigured) {
  throw new Error("Firebase Admin credentials are required in production (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).");
}
if (env.isProd && env.ALLOW_DEMO_AUTH) {
  throw new Error("ALLOW_DEMO_AUTH must be false in production.");
}
