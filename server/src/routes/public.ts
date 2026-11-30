import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env";
import { db } from "../db";
import { asyncHandler, HttpError, parseBody } from "../lib/http";
import { catalog } from "../services/catalog";
import { programmeFee, resolveFact, summarizeCollege } from "../services/facts";
import { naacScore } from "../services/scoring";
import { getCreditSummary } from "../services/scrapingdog/client";

export const publicRouter = Router();

publicRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    res.json({
      ok: true,
      services: {
        database: db.kind,
        firebaseAuth: env.firebaseConfigured,
        demoAuth: env.ALLOW_DEMO_AUTH,
        openai: env.openaiConfigured,
        openaiModel: env.openaiConfigured ? env.OPENAI_MODEL : null,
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
        city: z.string().optional(),
        ownership: z.enum(["private", "government"]).optional(),
        type: z.string().optional(),
        course: z.string().default("BCA"),
        minFee: z.coerce.number().optional(),
        maxFee: z.coerce.number().optional(),
        accreditation: z.string().optional(),
        hasPlacementData: z.enum(["true", "false"]).optional(),
        womenOnly: z.enum(["true", "false"]).optional(),
        sort: z.enum(["name", "fee-asc", "fee-desc", "median-desc", "accreditation"]).default("name"),
      })
      .parse(req.query);
    const colleges = await catalog.colleges();
    let rows = colleges.map((c) => summarizeCollege(c, q.course));
    if (q.q) {
      const t = q.q.toLowerCase();
      rows = rows.filter((r) => `${r.name} ${r.shortName ?? ""} ${r.city} ${r.course?.specializations.join(" ")}`.toLowerCase().includes(t));
    }
    if (q.city) rows = rows.filter((r) => r.city.toLowerCase() === q.city!.toLowerCase());
    if (q.ownership) rows = rows.filter((r) => r.ownership === q.ownership);
    if (q.type) rows = rows.filter((r) => r.institutionType === q.type);
    if (q.minFee !== undefined) rows = rows.filter((r) => r.programmeFee !== null && r.programmeFee >= q.minFee!);
    if (q.maxFee !== undefined) rows = rows.filter((r) => r.programmeFee !== null && r.programmeFee <= q.maxFee!);
    if (q.accreditation) rows = rows.filter((r) => (r.accreditation ?? "").toUpperCase().includes(q.accreditation!.toUpperCase()));
    if (q.hasPlacementData === "true") rows = rows.filter((r) => r.medianLPA !== null || r.averageLPA !== null);
    if (q.womenOnly === "false") rows = rows.filter((r) => !r.womenOnly);
    const cmp: Record<string, (a: (typeof rows)[0], b: (typeof rows)[0]) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      "fee-asc": (a, b) => (a.programmeFee ?? Infinity) - (b.programmeFee ?? Infinity),
      "fee-desc": (a, b) => (b.programmeFee ?? -1) - (a.programmeFee ?? -1),
      "median-desc": (a, b) => (b.medianLPA ?? -1) - (a.medianLPA ?? -1),
      accreditation: (a, b) => (naacScore(b.accreditation) ?? -1) - (naacScore(a.accreditation) ?? -1),
    };
    rows.sort(cmp[q.sort]);
    res.json({ total: rows.length, results: rows });
  }),
);

publicRouter.get(
  "/colleges/:slug",
  asyncHandler(async (req, res) => {
    const colleges = await catalog.colleges();
    const college = colleges.find((c) => c.slug === req.params.slug || c.id === req.params.slug);
    if (!college) throw new HttpError(404, "College not found");
    const course = college.courses[0];
    res.json({
      college,
      summary: summarizeCollege(college),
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
    const picked = body.ids.map((id) => colleges.find((c) => c.id === id || c.slug === id)).filter(Boolean);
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
    res.json({
      results: rows,
      notes: [
        "Figures are reported by the sources shown on each college page; most are third-party aggregators and unverified.",
        "Cost-to-package ratio = estimated total cost ÷ one year of the reported median (or average) package. Lower means the reported package recovers the cost faster. It is not a salary prediction.",
        "Placement figures may cover the whole university, not only BCA. Check the scope on each college page.",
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
