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
  SCRAPINGDOG_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(1),
  SCRAPINGDOG_TIMEOUT_MS: z.coerce.number().default(60000),
  JOB_SEARCH_CACHE_HOURS: z.coerce.number().default(72),

  // AI. Default provider is Google Gemini (fast, free tier). Scrapingdog's ChatGPT API and OpenAI are alternatives.
  AI_PROVIDER: z.enum(["gemini", "scrapingdog", "openai", "none"]).optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default("gemini-flash-latest"),
  /** Fill missing college facts with Gemini + Google Search (sources kept, marked web-researched). */
  ENRICH_COLLEGES: z.string().optional(),
  ENRICH_INTERVAL_MS: z.coerce.number().int().min(1000).default(8000),
  YOUTUBE_API_KEY: z.string().optional(),
  AI_DAILY_REQUEST_LIMIT_PER_USER: z.coerce.number().int().min(1).default(80),
  /** Also use AI (not only rules) to read every scraped college page. Costs SCRAPINGDOG_AI_CREDITS per page with the Scrapingdog provider. */
  AI_EXTRACT_PAGES: z.string().optional(),
  SCRAPINGDOG_AI_CREDITS: z.coerce.number().int().min(1).default(10),
  SCRAPINGDOG_AI_DAILY_CREDIT_CAP: z.coerce.number().int().min(0).default(2000),
  SCRAPINGDOG_AI_MAX_PROMPT_CHARS: z.coerce.number().int().min(1500).max(30000).default(6000),

  // Optional alternative provider
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-5-mini"),
});

const parsed = schema.parse(process.env);

/** On Google Cloud (Cloud Run sets K_SERVICE) the server uses its built-in service account, so no key is needed. */
const onGoogleCloud = Boolean(process.env.K_SERVICE || process.env.GOOGLE_APPLICATION_CREDENTIALS);
const firebaseConfigured = Boolean(parsed.FIREBASE_PROJECT_ID && ((parsed.FIREBASE_CLIENT_EMAIL && parsed.FIREBASE_PRIVATE_KEY) || onGoogleCloud));

const aiProvider: "gemini" | "scrapingdog" | "openai" | null = (() => {
  const want = parsed.AI_PROVIDER ?? (parsed.OPENAI_API_KEY ? "openai" : parsed.GEMINI_API_KEY ? "gemini" : "none");
  if (want === "gemini" && parsed.GEMINI_API_KEY) return "gemini";
  if (want === "scrapingdog" && parsed.SCRAPINGDOG_API_KEY) return "scrapingdog";
  if (want === "openai" && parsed.OPENAI_API_KEY) return "openai";
  return null;
})();
const flag = (v: string | undefined, dflt: boolean) => (v === undefined || v === "" ? dflt : ["1", "true", "yes", "on"].includes(v.toLowerCase()));
// Page extraction with AI is on by default only when it costs no Scrapingdog credits.
const aiExtractPages = aiProvider !== null && flag(parsed.AI_EXTRACT_PAGES, aiProvider !== "scrapingdog");

// Live web research (college research, jobs fallback, courses, review summaries): same provider as AI when it can search.
const webSearchProvider: "openai" | "gemini" | null =
  aiProvider === "openai" ? "openai" : aiProvider === "gemini" ? "gemini" : parsed.OPENAI_API_KEY ? "openai" : parsed.GEMINI_API_KEY ? "gemini" : null;

export const env = {
  onGoogleCloud,
  ...parsed,
  FIREBASE_PRIVATE_KEY: parsed.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  firebaseConfigured,
  // Use the local JSON store when explicitly asked, or when Firebase is not configured in development.
  useLocalStore: parsed.USE_LOCAL_STORE || (!firebaseConfigured && parsed.NODE_ENV !== "production"),
  scrapingdogConfigured: Boolean(parsed.SCRAPINGDOG_API_KEY),
  openaiConfigured: Boolean(parsed.OPENAI_API_KEY),
  aiProvider,
  aiConfigured: aiProvider !== null,
  aiExtractPages,
  geminiConfigured: Boolean(parsed.GEMINI_API_KEY),
  webSearchProvider,
  webSearchConfigured: webSearchProvider !== null,
  enrichColleges: webSearchProvider !== null && flag(parsed.ENRICH_COLLEGES, true),
  youtubeConfigured: Boolean(parsed.YOUTUBE_API_KEY),
  adminEmails: parsed.ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean),
  isProd: parsed.NODE_ENV === "production",
};

if (env.isProd && !firebaseConfigured) {
  throw new Error("Firebase Admin credentials are required in production (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).");
}
if (env.isProd && env.ALLOW_DEMO_AUTH) {
  throw new Error("ALLOW_DEMO_AUTH must be false in production.");
}
