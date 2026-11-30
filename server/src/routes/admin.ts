import { env } from "../config/env";
import { Router } from "express";
import { z } from "zod";
import { Collections, db } from "../db";
import { asyncHandler, HttpError, nowIso, parseBody, slugify } from "../lib/http";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { catalog, invalidateCatalog } from "../services/catalog";
import { getCreditSummary } from "../services/scrapingdog/client";
import { applyReview, bulkApply, discoverAndScrape, reextractReview, runCollegeExtraction, searchOpportunities, type ExtractionReview } from "../services/scrapingdog/pipeline";
import { summarizeCollege } from "../services/facts";
import type { College, Fact } from "../types/domain";
import { campaignInput, createCampaign, estimate, pauseCampaign, presets, startCampaign, type Campaign } from "../services/campaigns";
import { discoverColleges, hostOf } from "../services/scrapingdog/discovery";
import { PROGRAMMES, normaliseProgramme } from "../seed/india";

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
        provider: env.aiProvider,
        requestsToday: usage.filter((u) => u.uid && u.day === day).reduce((s, u) => s + (u.requests ?? 0), 0),
        tokensToday: usage.filter((u) => u.uid && u.day === day).reduce((s, u) => s + (u.tokens ?? 0), 0),
        tokensAllTime: usage.filter((u) => u.uid).reduce((s, u) => s + (u.tokens ?? 0), 0),
        creditsToday: usage.find((u) => u.id === `_scrapingdog_ai_${day}`)?.credits ?? 0,
        dailyCreditCap: env.SCRAPINGDOG_AI_DAILY_CREDIT_CAP,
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
  visibility: z.enum(["public", "hidden"]).optional(),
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
    await db.update(Collections.colleges, id, { ...input, ...(input.website ? { websiteHost: hostOf(input.website) } : {}), updatedAt: nowIso() });
    invalidateCatalog(Collections.colleges);
    res.json({ ok: true });
  }),
);

// ── India-wide campaigns
adminRouter.get("/campaigns/presets", asyncHandler(async (_req, res) => res.json({ ...presets(), programmes: PROGRAMMES.map((p) => p.name) })));
adminRouter.post("/campaigns/estimate", asyncHandler(async (req, res) => res.json(estimate(parseBody(campaignInput, req.body)))));
adminRouter.get(
  "/campaigns",
  asyncHandler(async (_req, res) => {
    res.json({ results: await db.list<Campaign>(Collections.campaigns, { orderBy: { field: "createdAt", direction: "desc" }, limit: 50 }) });
  }),
);
adminRouter.post(
  "/campaigns",
  asyncHandler(async (req, res) => {
    const input = parseBody(campaignInput, req.body);
    const c = await createCampaign(input, req.user!.uid);
    res.status(201).json(c);
  }),
);
adminRouter.post("/campaigns/:id/start", asyncHandler(async (req, res) => res.json(await startCampaign(String(req.params.id)))));
adminRouter.post("/campaigns/:id/pause", asyncHandler(async (req, res) => res.json(await pauseCampaign(String(req.params.id)))));

// One-off discovery search (5 credits)
adminRouter.post(
  "/discover/search",
  asyncHandler(async (req, res) => {
    const input = parseBody(z.object({ programme: z.string(), city: z.string().min(2), state: z.string().min(2), page: z.number().int().min(0).max(4).default(0) }), req.body);
    res.json(await discoverColleges({ ...input, uid: req.user!.uid }));
  }),
);

// Bulk apply facts that pass every guard (official source, verbatim evidence, plausible value)
adminRouter.post(
  "/reviews/bulk-apply",
  asyncHandler(async (req, res) => {
    const input = parseBody(z.object({ officialOnly: z.boolean().default(true), collegeId: z.string().optional(), campaignId: z.string().optional(), limit: z.number().int().min(1).max(2000).default(500) }), req.body);
    res.json(await bulkApply({ ...input, uid: req.user!.uid }));
  }),
);

// CSV import of colleges (e.g. exported from AISHE / UGC / state lists): name,city,state,website,type,ownership,programmes
adminRouter.post(
  "/colleges/import",
  asyncHandler(async (req, res) => {
    const { csv, visibility } = parseBody(z.object({ csv: z.string().min(10).max(2_000_000), visibility: z.enum(["public", "hidden"]).default("hidden") }), req.body);
    const rows = parseCsv(csv);
    const header = rows.shift()?.map((h) => h.toLowerCase().trim()) ?? [];
    const col = (r: string[], k: string) => r[header.indexOf(k)]?.trim() ?? "";
    if (!header.includes("name") || !header.includes("city") || !header.includes("state")) throw new HttpError(400, "CSV needs at least name, city and state columns.");
    const existing = await db.list<College>(Collections.colleges);
    const ids = new Set(existing.map((c) => c.id));
    const hosts = new Set(existing.map((c) => c.websiteHost ?? (c.website ? hostOf(c.website) : "")).filter(Boolean));
    let created = 0;
    let skipped = 0;
    for (const r of rows) {
      const name = col(r, "name");
      if (name.length < 3) { skipped++; continue; }
      const website = col(r, "website");
      const url = website ? (website.startsWith("http") ? website : `https://${website}`) : undefined;
      const host = url ? hostOf(url) : "";
      const id = slugify(`${name}-${col(r, "city")}`).slice(0, 90);
      if (ids.has(id) || (host && hosts.has(host))) { skipped++; continue; }
      const programmes = col(r, "programmes").split(/[;|]/).map((p) => normaliseProgramme(p.trim())).filter(Boolean) as (typeof PROGRAMMES)[number][];
      const college: College = {
        id, slug: id, name, city: col(r, "city"), state: col(r, "state"),
        ownership: /gov/i.test(col(r, "ownership")) ? "government" : "private",
        institutionType: /univ/i.test(col(r, "type")) ? "university" : "affiliated-college",
        website: url ? `https://${new URL(url).hostname}/` : undefined,
        websiteHost: host || undefined,
        courses: programmes.map((p) => ({ name: p.name, level: p.level, durationYears: p.durationYears })),
        dataStatus: "seeded-research", visibility, scrapedAt: null, lastVerifiedAt: null, updatedAt: nowIso(),
      };
      await db.set(Collections.colleges, id, college);
      ids.add(id);
      if (host) hosts.add(host);
      created++;
    }
    invalidateCatalog(Collections.colleges);
    res.json({ created, skipped, total: rows.length });
  }),
);

// Admin college list (includes hidden), paginated
adminRouter.get(
  "/colleges",
  asyncHandler(async (req, res) => {
    const q = z.object({ q: z.string().optional(), visibility: z.enum(["public", "hidden", "all"]).default("all"), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(10).max(200).default(50) }).parse(req.query);
    let rows = await catalog.colleges();
    if (q.visibility !== "all") rows = rows.filter((c) => (c.visibility ?? "public") === q.visibility);
    if (q.q) { const t = q.q.toLowerCase(); rows = rows.filter((c) => `${c.name} ${c.city} ${c.state} ${c.website ?? ""}`.toLowerCase().includes(t)); }
    rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({
      total: rows.length,
      page: q.page,
      results: rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize).map((c) => ({ ...summarizeCollege(c), visibility: c.visibility ?? "public", scrapedAt: c.scrapedAt ?? null, courses: c.courses.map((x) => x.name), discovered: !!c.discovery })),
    });
  }),
);

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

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
