import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env";
import { db } from "../db";
import { asyncHandler, HttpError, parseBody } from "../lib/http";
import { enrichInBackground } from "../services/enrich";
import { catalog } from "../services/catalog";
import { programmeFee, resolveFact, summarizeCollege } from "../services/facts";
import { naacScore } from "../services/scoring";
import { getCreditSummary } from "../services/scrapingdog/client";
import { PROGRAMME_NAMES } from "../seed/india";
import { coordsFor, distanceKm } from "../seed/geo";
import type { College } from "../types/domain";

const isPublic = (c: College) => !c.excluded;

export const publicRouter = Router();

publicRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    res.json({
      ok: true,
      services: {
        database: db.kind,
        firebaseAuth: Boolean(env.FIREBASE_PROJECT_ID),
        firestore: env.firebaseConfigured,
        demoAuth: env.ALLOW_DEMO_AUTH,
        ai: env.aiConfigured,
        aiProvider: env.aiProvider,
        aiLabel: env.aiProvider === "gemini" ? "Google Gemini" : env.aiProvider === "scrapingdog" ? "Scrapingdog ChatGPT API" : env.aiProvider === "openai" ? `OpenAI ${env.OPENAI_MODEL}` : null,
        scrapingdog: env.scrapingdogConfigured,
      },
      credits: await getCreditSummary(),
    });
  }),
);

publicRouter.get(
  "/colleges",
  asyncHandler(async (req, res) => {
    const q = z
      .object({
        q: z.string().optional(),
        state: z.string().optional(),
        city: z.string().optional(),
        ownership: z.enum(["private", "government"]).optional(),
        type: z.string().optional(),
        course: z.string().default("BCA"),
        minFee: z.coerce.number().optional(),
        maxFee: z.coerce.number().optional(),
        accreditation: z.string().optional(),
        hasPlacementData: z.enum(["true", "false"]).optional(),
        womenOnly: z.enum(["true", "false"]).optional(),
        near: z.string().regex(/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/).optional(),
        sort: z.enum(["relevance", "distance", "name", "fee-asc", "fee-desc", "median-desc", "accreditation"]).default("relevance"),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(5).max(100).default(25),
      })
      .parse(req.query);
    const any = q.course === "any";
    const colleges = (await catalog.colleges()).filter(isPublic).filter((c) => any || c.courses.some((x) => x.name.toLowerCase() === q.course.toLowerCase()));
    let rows = colleges.map((c) => summarizeCollege(c, any ? (c.courses.find((x) => x.totalFee?.length || x.annualFee?.length) ?? c.courses[0])?.name : q.course));
    if (q.q) {
      const t = q.q.toLowerCase();
      rows = rows.filter((r) => `${r.name} ${r.shortName ?? ""} ${r.city} ${r.course?.specializations.join(" ")}`.toLowerCase().includes(t));
    }
    if (q.state) rows = rows.filter((r) => r.state.toLowerCase() === q.state!.toLowerCase());
    if (q.city) rows = rows.filter((r) => r.city.toLowerCase() === q.city!.toLowerCase());
    if (q.ownership) rows = rows.filter((r) => r.ownership === q.ownership);
    if (q.type) rows = rows.filter((r) => r.institutionType === q.type);
    if (q.minFee !== undefined) rows = rows.filter((r) => r.programmeFee !== null && r.programmeFee >= q.minFee!);
    if (q.maxFee !== undefined) rows = rows.filter((r) => r.programmeFee !== null && r.programmeFee <= q.maxFee!);
    if (q.accreditation) rows = rows.filter((r) => (r.accreditation ?? "").toUpperCase().includes(q.accreditation!.toUpperCase()));
    if (q.hasPlacementData === "true") rows = rows.filter((r) => r.medianLPA !== null || r.averageLPA !== null);
    if (q.womenOnly === "false") rows = rows.filter((r) => !r.womenOnly);
    // "Near me": straight-line distance from the student's location to each college's city.
    const origin = q.near ? (q.near.split(",").map(Number) as [number, number]) : null;
    const dist = new Map<string, number | null>();
    if (origin) {
      for (const r of rows) {
        const cc = coordsFor(r.city);
        dist.set(r.id, cc ? distanceKm(origin, cc) : null);
      }
      rows = rows.filter((r) => (dist.get(r.id) ?? Infinity) <= 400);
    }
    const richness = (r: (typeof rows)[0]) => (r.programmeFee !== null ? 3 : 0) + (r.medianLPA !== null || r.averageLPA !== null ? 2 : 0) + (r.accreditation ? 1 : 0);
    const cmp: Record<string, (a: (typeof rows)[0], b: (typeof rows)[0]) => number> = {
      relevance: (a, b) => richness(b) - richness(a) || a.name.localeCompare(b.name),
      distance: (a, b) => (dist.get(a.id) ?? Infinity) - (dist.get(b.id) ?? Infinity) || richness(b) - richness(a),
      name: (a, b) => a.name.localeCompare(b.name),
      "fee-asc": (a, b) => (a.programmeFee ?? Infinity) - (b.programmeFee ?? Infinity),
      "fee-desc": (a, b) => (b.programmeFee ?? -1) - (a.programmeFee ?? -1),
      "median-desc": (a, b) => (b.medianLPA ?? -1) - (a.medianLPA ?? -1),
      accreditation: (a, b) => (naacScore(b.accreditation) ?? -1) - (naacScore(a.accreditation) ?? -1),
    };
    rows.sort(cmp[origin && q.sort === "relevance" ? "distance" : q.sort]);
    const pageRows = rows.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
    // Research colleges on this page that are missing data, so the list fills in as people browse.
    let enriching = 0;
    for (const r of pageRows) {
      if (enriching >= 4) break;
      const c = colleges.find((x) => x.id === r.id);
      if (c && enrichInBackground(c)) enriching++;
    }
    res.json({ total: rows.length, page: q.page, pageSize: q.pageSize, enriching, results: origin ? pageRows.map((r) => ({ ...r, distanceKm: dist.get(r.id) ?? null })) : pageRows });
  }),
);

/** Filter options built from the data actually in the catalogue (public colleges only). */
publicRouter.get(
  "/colleges/facets",
  asyncHandler(async (_req, res) => {
    const colleges = (await catalog.colleges()).filter(isPublic);
    const states = new Map<string, Map<string, number>>();
    const courses = new Map<string, number>();
    for (const c of colleges) {
      const cities = states.get(c.state) ?? new Map<string, number>();
      cities.set(c.city, (cities.get(c.city) ?? 0) + 1);
      states.set(c.state, cities);
      for (const x of c.courses) courses.set(x.name, (courses.get(x.name) ?? 0) + 1);
    }
    res.json({
      total: colleges.length,
      courses: PROGRAMME_NAMES.map((name) => ({ name, count: courses.get(name) ?? 0 })),
      states: [...states.entries()]
        .map(([state, cities]) => ({ state, count: [...cities.values()].reduce((a, b) => a + b, 0), cities: [...cities.entries()].map(([city, count]) => ({ city, count })).sort((a, b) => b.count - a.count) }))
        .sort((a, b) => b.count - a.count),
    });
  }),
);

publicRouter.get(
  "/colleges/:slug",
  asyncHandler(async (req, res) => {
    const colleges = await catalog.colleges();
    const college = colleges.find((c) => (c.slug === req.params.slug || c.id === req.params.slug) && isPublic(c));
    if (!college) throw new HttpError(404, "College not found");
    const wanted = typeof req.query.course === "string" ? req.query.course.toLowerCase() : null;
    const withData = college.courses.find((c) => c.totalFee?.length || c.annualFee?.length);
    const course = (wanted && college.courses.find((c) => c.name.toLowerCase() === wanted)) || withData || college.courses[0];
    res.json({
      college,
      enriching: enrichInBackground(college),
      course: course?.name ?? null,
      summary: summarizeCollege(college, course?.name),
      resolved: {
        programmeFee: programmeFee(course),
        hostelAnnual: resolveFact(college.hostelAnnual),
        medianLPA: resolveFact(college.placements?.medianLPA),
        averageLPA: resolveFact(college.placements?.averageLPA),
        highestLPA: resolveFact(college.placements?.highestLPA),
        accreditation: resolveFact(college.accreditation),
        establishedYear: resolveFact(college.establishedYear),
        minClass12Percent: resolveFact(course?.minClass12Percent),
        seats: resolveFact(course?.seats),
      },
    });
  }),
);

publicRouter.post(
  "/colleges/compare",
  asyncHandler(async (req, res) => {
    const body = parseBody(z.object({ ids: z.array(z.string()).min(2).max(4), course: z.string().default("BCA"), includeHostel: z.boolean().default(false) }), req.body);
    const colleges = await catalog.colleges();
    const picked = body.ids.map((id) => colleges.find((c) => (c.id === id || c.slug === id) && isPublic(c))).filter(Boolean);
    if (picked.length < 2) throw new HttpError(400, "Pick at least two valid colleges.");
    const rows = picked.map((c) => {
      const s = summarizeCollege(c!, body.course);
      const years = s.course?.durationYears ?? 3;
      const hostelTotal = body.includeHostel && s.hostelAnnual ? s.hostelAnnual * years : null;
      const total = s.programmeFee !== null ? s.programmeFee + (hostelTotal ?? 0) : null;
      const pkg = s.medianLPA ?? s.averageLPA;
      return {
        ...s,
        hostelTotal,
        totalCost: total,
        costToPackageRatio: total !== null && pkg ? +(total / (pkg * 100000)).toFixed(2) : null,
        costToPackageBasis: s.medianLPA !== null ? "median" : s.averageLPA !== null ? "average" : null,
        accreditationScore: naacScore(s.accreditation),
      };
    });
    const enriching = picked.map((c) => enrichInBackground(c!)).some(Boolean);
    res.json({
      results: rows,
      enriching,
      notes: [
        "Every figure links to the page it came from on the college profile. Figures marked unverified have not been checked by our team yet.",
        "Cost-to-package ratio = estimated total cost ÷ one year of the reported median (or average) package. Lower means the reported package recovers the cost faster. It is not a salary prediction.",
        `Placement figures may cover the whole institution, not only ${body.course}. Check the scope on each college page.`,
      ],
    });
  }),
);

publicRouter.get(
  "/courses",
  asyncHandler(async (req, res) => {
    const q = z
      .object({
        q: z.string().optional(),
        skill: z.string().optional(),
        pricing: z.enum(["free", "paid", "any"]).default("any"),
        level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
        platform: z.string().optional(),
        certificate: z.enum(["any", "free", "paid"]).default("any"),
      })
      .parse(req.query);
    let rows = await catalog.courses();
    if (q.q) {
      const t = q.q.toLowerCase();
      rows = rows.filter((c) => `${c.title} ${c.platform} ${c.provider} ${c.description} ${c.skills.join(" ")}`.toLowerCase().includes(t));
    }
    if (q.skill) rows = rows.filter((c) => c.skills.includes(q.skill!));
    if (q.pricing === "free") rows = rows.filter((c) => c.pricing === "free" || c.pricing === "free-audit");
    if (q.pricing === "paid") rows = rows.filter((c) => c.pricing === "paid" || c.pricing === "subscription");
    if (q.level) rows = rows.filter((c) => c.level === q.level);
    if (q.platform) rows = rows.filter((c) => c.platform === q.platform);
    if (q.certificate !== "any") rows = rows.filter((c) => c.certificate === q.certificate);
    res.json({ total: rows.length, results: rows.sort((a, b) => a.title.localeCompare(b.title)) });
  }),
);

publicRouter.get("/skills", asyncHandler(async (_req, res) => res.json({ results: await catalog.skills() })));
publicRouter.get("/career-paths", asyncHandler(async (_req, res) => res.json({ results: await catalog.careerPaths() })));
publicRouter.get("/project-templates", asyncHandler(async (_req, res) => res.json({ results: await catalog.projectTemplates() })));
