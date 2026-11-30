import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env";
import { Collections, db } from "../db";
import { asyncHandler, HttpError, nowIso, parseBody } from "../lib/http";
import { optionalAuth, requireAuth } from "../middleware/auth";
import { catalog, patchCachedCollege } from "../services/catalog";
import { webSearch } from "../services/ai/webSearch";
import { extractJson } from "../services/ai/scrapingdogAi";
import { summarizeCollege } from "../services/facts";
import { coordsFor, distanceKm } from "../seed/geo";
import type { College, StudentProfile } from "../types/domain";

/**
 * College reviews and nearby colleges.
 * - Student reviews: written on CollegeCompass by signed-in students, one per student per college.
 * - Online summary: AI web research over public review pages, returned with the pages it read.
 *   It is a summary of what is said online, never presented as individual reviews.
 */
export const reviewsRouter = Router();

const ASPECTS = ["academics", "faculty", "placements", "infrastructure", "campusLife", "value"] as const;

interface Review {
  id: string;
  collegeId: string;
  uid: string;
  authorName: string;
  relation: "current-student" | "alumni" | "applicant" | "parent";
  programme?: string;
  graduationYear?: number | null;
  overall: number;
  ratings: Partial<Record<(typeof ASPECTS)[number], number>>;
  title: string;
  pros: string;
  cons: string;
  createdAt: string;
  updatedAt: string;
}

const findCollege = async (idOrSlug: string) => {
  const c = (await catalog.colleges()).find((x) => (x.id === idOrSlug || x.slug === idOrSlug) && !x.excluded);
  if (!c) throw new HttpError(404, "College not found");
  return c;
};

const rating = z.number().int().min(1).max(5);
const reviewInput = z.object({
  relation: z.enum(["current-student", "alumni", "applicant", "parent"]),
  programme: z.string().max(60).optional(),
  graduationYear: z.number().int().min(1980).max(2035).nullable().optional(),
  overall: rating,
  ratings: z.object(Object.fromEntries(ASPECTS.map((a) => [a, rating.optional()])) as Record<(typeof ASPECTS)[number], z.ZodOptional<typeof rating>>).default({}),
  title: z.string().trim().min(4).max(100),
  pros: z.string().trim().min(10).max(1500),
  cons: z.string().trim().min(10).max(1500),
  showName: z.boolean().default(true),
});

function aggregate(rows: Review[]) {
  const avg = (xs: number[]) => (xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1) : null);
  return {
    count: rows.length,
    overall: avg(rows.map((r) => r.overall)),
    aspects: Object.fromEntries(ASPECTS.map((a) => [a, avg(rows.map((r) => r.ratings[a]).filter((x): x is number => typeof x === "number"))])),
    distribution: [5, 4, 3, 2, 1].map((stars) => ({ stars, count: rows.filter((r) => r.overall === stars).length })),
  };
}

reviewsRouter.get(
  "/colleges/:id/reviews",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const college = await findCollege(String(req.params.id));
    const rows = (await db.list<Review>(Collections.reviews, { where: [["collegeId", "==", college.id]] })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({
      summary: aggregate(rows),
      mine: req.user ? rows.find((r) => r.uid === req.user!.uid)?.id ?? null : null,
      results: rows.map(({ uid, ...r }) => ({ ...r, isMine: req.user?.uid === uid })),
      online: college.onlineReviews ?? null,
      onlineAvailable: env.webSearchConfigured,
    });
  }),
);

reviewsRouter.post(
  "/colleges/:id/reviews",
  requireAuth,
  rateLimit({ windowMs: 60 * 60_000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false }),
  asyncHandler(async (req, res) => {
    const college = await findCollege(String(req.params.id));
    const body = parseBody(reviewInput, req.body);
    const id = `${college.id}_${req.user!.uid}`.slice(0, 140);
    const existing = await db.get<Review>(Collections.reviews, id);
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    const name = (profile?.name ?? req.user!.name ?? "Student").trim();
    const now = nowIso();
    const review: Review = {
      id,
      collegeId: college.id,
      uid: req.user!.uid,
      authorName: body.showName ? name.split(/\s+/)[0] : "Anonymous student",
      relation: body.relation,
      programme: body.programme,
      graduationYear: body.graduationYear ?? null,
      overall: body.overall,
      ratings: body.ratings,
      title: body.title,
      pros: body.pros,
      cons: body.cons,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.set(Collections.reviews, id, review);
    res.status(existing ? 200 : 201).json({ id });
  }),
);

reviewsRouter.delete(
  "/colleges/:id/reviews/mine",
  requireAuth,
  asyncHandler(async (req, res) => {
    const college = await findCollege(String(req.params.id));
    await db.delete(Collections.reviews, `${college.id}_${req.user!.uid}`.slice(0, 140));
    res.status(204).end();
  }),
);

// ── Online review summary (AI web research, with sources)
const onlineSchema = z.object({
  summary: z.string().nullish(),
  themes: z
    .array(z.object({ topic: z.string(), sentiment: z.string().nullish(), detail: z.string() }))
    .nullish()
    .catch([]),
  ratings: z
    .array(z.object({ site: z.string(), rating: z.coerce.number(), outOf: z.coerce.number().nullish(), reviewCount: z.coerce.number().nullish(), url: z.string().nullish() }))
    .nullish()
    .catch([]),
});
const inFlight = new Map<string, Promise<void>>();
const MONTH = 30 * 24 * 3600_000;

async function researchOnline(college: College) {
  const res = await webSearch(
    `Search the web for student reviews of "${college.name}" in ${college.city}, ${college.state}, India (sites like Shiksha, Careers360, Collegedunia, CollegeDekho, Google reviews, Quora, Reddit).
Summarise honestly what students say, including both praise and complaints, in 3 to 5 sentences.
List 4 to 6 recurring themes (academics, faculty, placements, infrastructure, hostel, fees, campus life) with sentiment positive / mixed / negative and one sentence each.
List any overall star ratings shown on review sites with the site name, rating, scale, number of reviews and the page URL.
Only report what you actually found. If you find too little, say so in the summary.
Reply with only JSON: {"summary":"","themes":[{"topic":"","sentiment":"positive","detail":""}],"ratings":[{"site":"","rating":4.1,"outOf":5,"reviewCount":120,"url":"https://..."}]}`,
    "reviews",
  );
  const parsed = onlineSchema.safeParse(extractJson(res.text));
  const data = parsed.success ? parsed.data : { summary: null, themes: [], ratings: [] };
  const online = {
    summary: data.summary?.slice(0, 900) ?? null,
    themes: (data.themes ?? []).slice(0, 6).map((t) => ({
      topic: t.topic.slice(0, 40),
      sentiment: /neg/i.test(t.sentiment ?? "") ? "negative" : /pos/i.test(t.sentiment ?? "") ? "positive" : "mixed",
      detail: t.detail.slice(0, 260),
    })),
    ratings: (data.ratings ?? [])
      .filter((r) => r.rating > 0 && r.rating <= (r.outOf ?? 5) && (r.outOf ?? 5) <= 10)
      .slice(0, 5)
      .map((r) => ({ site: r.site.slice(0, 40), rating: r.rating, outOf: r.outOf ?? 5, reviewCount: r.reviewCount ?? null, url: r.url && /^https?:\/\//.test(r.url) ? r.url : null })),
    sources: res.sources.slice(0, 8),
    fetchedAt: nowIso(),
  };
  await db.update(Collections.colleges, college.id, { onlineReviews: online });
  await patchCachedCollege(college.id);
}

reviewsRouter.post(
  "/colleges/:id/reviews/online",
  rateLimit({ windowMs: 60_000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false }),
  asyncHandler(async (req, res) => {
    const college = await findCollege(String(req.params.id));
    if (!env.webSearchConfigured) throw new HttpError(503, "Online review summaries are not available right now.", "unavailable");
    const fresh = college.onlineReviews && Date.now() - Date.parse(college.onlineReviews.fetchedAt) < MONTH;
    if (fresh) return res.json({ status: "done", online: college.onlineReviews });
    if (!inFlight.has(college.id)) {
      inFlight.set(
        college.id,
        researchOnline(college)
          .catch((e) => console.warn(`[reviews] ${college.name}: ${(e as Error).message}`))
          .finally(() => inFlight.delete(college.id)),
      );
    }
    res.json({ status: "running" });
  }),
);

reviewsRouter.get(
  "/colleges/:id/reviews/online",
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const college = (await catalog.colleges()).find((c) => c.id === id || c.slug === id);
    if (!college) throw new HttpError(404, "College not found");
    res.json({ status: inFlight.has(college.id) ? "running" : college.onlineReviews ? "done" : "none", online: college.onlineReviews ?? null });
  }),
);

// ── Nearby colleges
reviewsRouter.get(
  "/colleges/:id/nearby",
  asyncHandler(async (req, res) => {
    const college = await findCollege(String(req.params.id));
    const course = typeof req.query.course === "string" ? req.query.course : undefined;
    const here = coordsFor(college.city);
    const rows = (await catalog.colleges())
      .filter((c) => c.id !== college.id && !c.excluded)
      .map((c) => {
        const there = coordsFor(c.city);
        const sameCity = c.city.toLowerCase() === college.city.toLowerCase();
        const km = sameCity ? 0 : here && there ? distanceKm(here, there) : null;
        return { c, km, sameCity, sameState: c.state === college.state };
      })
      .filter((r) => r.sameCity || (r.km !== null && r.km <= 350) || (r.km === null && r.sameState))
      .sort((a, b) => (a.km ?? 9999) - (b.km ?? 9999) || Number(b.c.courses.some((x) => x.name === course)) - Number(a.c.courses.some((x) => x.name === course)) || a.c.name.localeCompare(b.c.name))
      .slice(0, 8)
      .map(({ c, km, sameCity }) => {
        const offered = c.courses.find((x) => x.name === course) ?? c.courses.find((x) => x.annualFee?.length || x.totalFee?.length) ?? c.courses[0];
        return { ...summarizeCollege(c, offered?.name), distanceKm: km, sameCity };
      });
    res.json({ city: college.city, results: rows });
  }),
);
