import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import { env } from "./config/env";
import { errorHandler } from "./lib/http";
import { publicRouter } from "./routes/public";
import { recommendRouter } from "./routes/recommend";
import { meRouter } from "./routes/me";
import { trackerRouter } from "./routes/trackers";
import { aiRouter } from "./routes/ai";
import { adminRouter } from "./routes/admin";
import { discoverRouter } from "./routes/discover";
import { reviewsRouter } from "./routes/reviews";
import { recoverCampaigns } from "./services/campaigns";
import { ensureReferenceData } from "./seed/ensure";
import { runEnrichmentQueue } from "./services/enrich";

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_ORIGIN.split(",").map((o) => o.trim()),
    allowedHeaders: ["Content-Type", "Authorization", "X-Demo-User", "X-Demo-Email"],
  }),
);
app.use(express.json({ limit: "200kb" }));
app.use(morgan(env.isProd ? "combined" : "dev"));

app.use("/api", rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false }));
// Tighter limit on endpoints that cost money (AI calls, Scrapingdog credits). Status polls (GET) are not counted.
const costly = rateLimit({ windowMs: 60_000, limit: 20, skip: (req) => req.method === "GET", standardHeaders: "draft-8", legacyHeaders: false, message: { error: { code: "rate_limited", message: "Too many AI requests. Wait a minute and try again." } } });
app.use(["/api/assistant", "/api/course-finder", "/api/admission/ask", "/api/career/guidance", "/api/interview", "/api/roadmaps/generate", "/api/projects/plan", "/api/me/journey/insight", "/api/opportunities/search", "/api/admin/scrape"], costly);

app.use("/api", publicRouter);
app.use("/api", discoverRouter);
app.use("/api", reviewsRouter);
app.use("/api", recommendRouter);
app.use("/api", meRouter);
app.use("/api", trackerRouter);
app.use("/api", aiRouter);
app.use("/api/admin", adminRouter);

app.use("/api", (_req, res) => res.status(404).json({ error: { code: "not_found", message: "Endpoint not found" } }));
app.use(errorHandler);

void recoverCampaigns().catch((e) => console.error("[campaigns] recovery failed", e));

const ready = ensureReferenceData().catch((e) => console.error("[seed] reference data check failed", e));
// Fill missing college facts with Gemini web research in the background (sources kept, marked unverified).
if (env.enrichColleges) void ready.then(() => setTimeout(() => void runEnrichmentQueue().catch((e) => console.error("[enrich] queue stopped", e)), 4000));
void ready.then(() => app.listen(env.PORT, () => {
  console.log(`[server] CollegeCompass API on :${env.PORT}`);
  console.log(`[server] Firebase: ${env.firebaseConfigured ? "configured" : "NOT configured"} · AI: ${env.aiProvider === "openai" ? `OpenAI ${env.OPENAI_MODEL}${env.enrichColleges ? " + web research" : ""}` : env.aiProvider === "gemini" ? `Gemini ${env.GEMINI_MODEL}${env.enrichColleges ? " + web research" : ""}` : env.aiProvider === "scrapingdog" ? `Scrapingdog ChatGPT API (${env.SCRAPINGDOG_AI_CREDITS} credits/call, page AI ${env.aiExtractPages ? "on" : "off"})` : env.aiProvider === "openai" ? `OpenAI ${env.OPENAI_MODEL}` : "NOT configured"} · YouTube: ${env.youtubeConfigured ? "configured" : "not set"} · Scrapingdog: ${env.scrapingdogConfigured ? "configured" : "NOT configured"} · Demo auth: ${env.ALLOW_DEMO_AUTH ? "ON" : "off"}`);
}));
