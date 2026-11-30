import { Router } from "express";
import { z } from "zod";
import { Collections, db } from "../db";
import { asyncHandler, HttpError, nowIso, parseBody, slugify } from "../lib/http";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { catalog, invalidateCatalog } from "../services/catalog";
import { getCreditSummary } from "../services/scrapingdog/client";
import { applyReview, discoverAndScrape, reextractReview, runCollegeExtraction, searchOpportunities, type ExtractionReview } from "../services/scrapingdog/pipeline";
import { summarizeCollege } from "../services/facts";
import type { College, Fact } from "../types/domain";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get(
  "/overview",
  asyncHandler(async (_req, res) => {
    const [users, profiles, colleges, courses, opps, jobs, reviews, usage] = await Promise.all([
      db.list<any>(Collections.users),
      db.list<any>(Collections.profiles),
      catalog.colleges(),
      catalog.courses(),
      db.list<any>(Collections.opportunities),
      db.list<any>(Collections.scrapingJobs, { orderBy: { field: "createdAt", direction: "desc" }, limit: 25 }),
      db.list<ExtractionReview>(Collections.extractionReviews, { where: [["status", "==", "pending"]] }),
      db.list<any>(Collections.aiUsage),
    ]);
    const unverifiedFacts = colleges.reduce((n, c) => n + allFacts(c).filter((f) => f.fact.status === "unverified").length, 0);
    const day = new Date().toISOString().slice(0, 10);
    res.json({
      counts: {
        users: users.length,
        profiles: profiles.length,
        colleges: colleges.length,
        courses: courses.length,
        opportunities: opps.length,
        pendingReviews: reviews.length,
        unverifiedFacts,
      },
      credits: await getCreditSummary(),
      recentJobs: jobs,
      ai: {
        requestsToday: usage.filter((u) => u.day === day).reduce((s, u) => s + u.requests, 0),
        tokensToday: usage.filter((u) => u.day === day).reduce((s, u) => s + u.tokens, 0),
        tokensAllTime: usage.reduce((s, u) => s + (u.tokens ?? 0), 0),
      },
    });
  }),
);

// ── Scraping
adminRouter.post(
  "/scrape/college",
  asyncHandler(async (req, res) => {
    const input = parseBody(z.object({ collegeId: z.string(), url: z.string().url(), dynamic: z.boolean().default(false), force: z.boolean().default(false) }), req.body);
    res.json(await runCollegeExtraction({ ...input, uid: req.user!.uid }));
  }),
);
adminRouter.post(
  "/scrape/discover",
  asyncHandler(async (req, res) => {
    const input = parseBody(z.object({ collegeId: z.string(), maxPages: z.number().int().min(0).max(4).default(2), dynamic: z.boolean().default(false) }), req.body);
    res.json(await discoverAndScrape(input.collegeId, { ...input, uid: req.user!.uid }));
  }),
);
adminRouter.post(
  "/reviews/:id/extract",
  asyncHandler(async (req, res) => {
    res.json(await reextractReview(String(req.params.id), req.user!.uid));
  }),
);
adminRouter.post(
  "/scrape/jobs",
  asyncHandler(async (req, res) => {
    const { query, force } = parseBody(z.object({ query: z.string().min(3).max(120), force: z.boolean().default(false) }), req.body);
    res.json(await searchOpportunities(query, req.user!.uid, { force }));
  }),
);
adminRouter.get(
  "/scrape/jobs-log",
  asyncHandler(async (_req, res) => {
    res.json({ results: await db.list(Collections.scrapingJobs, { orderBy: { field: "createdAt", direction: "desc" }, limit: 100 }), credits: await getCreditSummary() });
  }),
);

// ── Extraction reviews
adminRouter.get(
  "/reviews",
  asyncHandler(async (_req, res) => {
    res.json({ results: await db.list(Collections.extractionReviews, { orderBy: { field: "createdAt", direction: "desc" }, limit: 50 }) });
  }),
);
adminRouter.post(
  "/reviews/:id/apply",
  asyncHandler(async (req, res) => {
    const { factIndexes } = parseBody(z.object({ factIndexes: z.array(z.number().int().min(0)) }), req.body);
    const college = await applyReview(String(req.params.id), factIndexes, req.user!.uid);
    res.json({ summary: summarizeCollege(college) });
  }),
);
adminRouter.post(
  "/reviews/:id/discard",
  asyncHandler(async (req, res) => {
    await db.update(Collections.extractionReviews, String(req.params.id), { status: "discarded", decidedAt: nowIso(), decidedBy: req.user!.uid });
    res.json({ ok: true });
  }),
);

// ── Source verification: list every fact with provenance, verify/reject one
adminRouter.get(
  "/facts",
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : "unverified";
    const colleges = await catalog.colleges();
    const rows = colleges.flatMap((c) =>
      allFacts(c)
        .filter((f) => status === "all" || f.fact.status === status)
        .map((f) => ({ collegeId: c.id, collegeName: c.name, path: f.path, index: f.index, ...f.fact })),
    );
    res.json({ results: rows });
  }),
);
adminRouter.post(
  "/facts/decide",
  asyncHandler(async (req, res) => {
    const { collegeId, path, index, status } = parseBody(
      z.object({ collegeId: z.string(), path: z.string(), index: z.number().int().min(0), status: z.enum(["verified", "rejected", "unverified"]) }),
      req.body,
    );
    const college = await db.get<College>(Collections.colleges, collegeId);
    if (!college) throw new HttpError(404, "College not found");
    const list = getFactList(college, path);
    if (!list?.[index]) throw new HttpError(404, "Fact not found");
    list[index].status = status;
    if (status === "verified") college.lastVerifiedAt = nowIso();
    college.updatedAt = nowIso();
    await db.set(Collections.colleges, collegeId, college);
    invalidateCatalog(Collections.colleges);
    res.json({ ok: true, fact: list[index] });
  }),
);

// ── College management
const collegeInput = z.object({
  name: z.string().min(3).max(140),
  city: z.string().min(2).max(60),
  state: z.string().min(2).max(60),
  ownership: z.enum(["private", "government"]),
  institutionType: z.enum(["university", "affiliated-college", "deemed-university"]),
  website: z.string().url().optional().or(z.literal("")),
  affiliation: z.string().max(140).optional(),
  summary: z.string().max(600).optional(),
});
adminRouter.post(
  "/colleges",
  asyncHandler(async (req, res) => {
    const input = parseBody(collegeInput, req.body);
    const id = slugify(input.name);
    if (await db.get(Collections.colleges, id)) throw new HttpError(409, "A college with this name already exists.");
    const college: College = {
      ...input,
      website: input.website || undefined,
      id,
      slug: id,
      courses: [{ name: "BCA", level: "UG", durationYears: 3 }],
      dataStatus: "seeded-research",
      lastVerifiedAt: null,
      updatedAt: nowIso(),
    };
    await db.set(Collections.colleges, id, college);
    invalidateCatalog(Collections.colleges);
    res.status(201).json({ college });
  }),
);
adminRouter.patch(
  "/colleges/:id",
  asyncHandler(async (req, res) => {
    const input = parseBody(collegeInput.partial(), req.body);
    const id = String(req.params.id);
    if (!(await db.get(Collections.colleges, id))) throw new HttpError(404, "College not found");
    await db.update(Collections.colleges, id, { ...input, updatedAt: nowIso() });
    invalidateCatalog(Collections.colleges);
    res.json({ ok: true });
  }),
);

// ── Users
adminRouter.get(
  "/users",
  asyncHandler(async (_req, res) => {
    const [users, profiles] = await Promise.all([db.list<any>(Collections.users), db.list<any>(Collections.profiles)]);
    const p = new Map(profiles.map((x) => [x.id, x]));
    res.json({
      results: users.map((u) => ({ id: u.id, email: u.email, role: u.role, demo: !!u.demo, createdAt: u.createdAt, name: p.get(u.id)?.name ?? u.name ?? null, status: p.get(u.id)?.status ?? null })),
    });
  }),
);
adminRouter.patch(
  "/users/:id",
  asyncHandler(async (req, res) => {
    const { role } = parseBody(z.object({ role: z.enum(["student", "admin"]) }), req.body);
    if (req.params.id === req.user!.uid && role !== "admin") throw new HttpError(400, "You cannot remove your own admin role.");
    await db.update(Collections.users, String(req.params.id), { role });
    res.json({ ok: true });
  }),
);

// ── helpers
function allFacts(c: College): { path: string; index: number; fact: Fact<unknown> }[] {
  const out: { path: string; index: number; fact: Fact<unknown> }[] = [];
  const push = (path: string, list?: Fact<unknown>[]) => list?.forEach((fact, index) => out.push({ path, index, fact }));
  push("establishedYear", c.establishedYear);
  push("accreditation", c.accreditation);
  push("hostelAnnual", c.hostelAnnual);
  push("recruiters", c.recruiters as Fact<unknown>[] | undefined);
  push("placements.medianLPA", c.placements?.medianLPA);
  push("placements.averageLPA", c.placements?.averageLPA);
  push("placements.highestLPA", c.placements?.highestLPA);
  push("placements.placementPercent", c.placements?.placementPercent);
  c.courses.forEach((course, ci) => {
    for (const k of ["totalFee", "annualFee", "seats", "eligibility", "minClass12Percent", "admissionMode"] as const) {
      push(`courses.${ci}.${k}`, course[k] as Fact<unknown>[] | undefined);
    }
  });
  return out;
}

function getFactList(c: College, path: string): Fact<unknown>[] | undefined {
  const parts = path.split(".");
  let cur: any = c;
  for (const p of parts) cur = cur?.[/^\d+$/.test(p) ? Number(p) : p];
  return Array.isArray(cur) ? cur : undefined;
}
