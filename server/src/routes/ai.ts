import { Router } from "express";
import { z } from "zod";
import { Collections, db } from "../db";
import { asyncHandler, HttpError, nowIso, parseBody } from "../lib/http";
import { requireAuth } from "../middleware/auth";
import { catalog } from "../services/catalog";
import { retrieve } from "../services/retrieval";
import { admissionAssistant, answerFeedback, assistantAnswer, careerGuidance, interviewQuestions } from "../services/ai/services";
import { calculatePlan, financePlanSchema } from "../services/finance";
import { cachedJobSearch, jobSearchStatus, startJobSearch } from "../services/jobs";
import { env } from "../config/env";
import { mustProfile } from "./me";
import type { Opportunity, StudentProfile } from "../types/domain";

export const aiRouter = Router();
aiRouter.use(requireAuth);

// ── AI personal assistant with retrieval-augmented generation
aiRouter.get(
  "/assistant/conversations",
  asyncHandler(async (req, res) => {
    const rows = await db.list<any>(Collections.conversations, { where: [["uid", "==", req.user!.uid]], orderBy: { field: "updatedAt", direction: "desc" }, limit: 20 });
    res.json({ results: rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updatedAt })) });
  }),
);
aiRouter.get(
  "/assistant/conversations/:id",
  asyncHandler(async (req, res) => {
    const c = await db.get<any>(Collections.conversations, String(req.params.id));
    if (!c || c.uid !== req.user!.uid) throw new HttpError(404, "Not found");
    res.json(c);
  }),
);

aiRouter.post(
  "/assistant/ask",
  asyncHandler(async (req, res) => {
    const { question, conversationId } = parseBody(z.object({ question: z.string().min(2).max(1500), conversationId: z.string().optional() }), req.body);
    const uid = req.user!.uid;
    const profile = await db.get<StudentProfile>(Collections.profiles, uid);
    let convo = conversationId ? await db.get<any>(Collections.conversations, conversationId) : null;
    if (convo && convo.uid !== uid) throw new HttpError(404, "Not found");

    const enriched = `${question} ${profile?.academic.degree ?? ""} ${profile?.career.targetTrack ?? ""}`;
    const docs = await retrieve(enriched, 8);
    const history = (convo?.messages ?? []).map((m: any) => ({ role: m.role, content: m.content }));
    const out = await assistantAnswer(uid, question, profile, docs, history);
    const cited = docs.filter((d) => out.citedSourceIds.includes(d.id)).map((d) => ({ id: d.id, type: d.type, title: d.title, url: d.url }));

    const now = nowIso();
    const messages = [
      ...(convo?.messages ?? []),
      { role: "user", content: question, at: now },
      { role: "assistant", content: out.answer, at: now, sources: cited, suggestedActions: out.suggestedActions, missingInformation: out.missingInformation },
    ].slice(-40);
    if (convo) {
      await db.update(Collections.conversations, convo.id, { messages, updatedAt: now });
    } else {
      const id = await db.add(Collections.conversations, { uid, title: question.slice(0, 70), messages, createdAt: now, updatedAt: now });
      convo = { id };
    }
    res.json({ conversationId: convo.id, message: messages[messages.length - 1], retrievedCount: docs.length });
  }),
);

// ── Admission assistant
aiRouter.post(
  "/admission/ask",
  asyncHandler(async (req, res) => {
    const { collegeId, question } = parseBody(z.object({ collegeId: z.string(), question: z.string().min(3).max(800) }), req.body);
    const college = (await catalog.colleges()).find((c) => c.id === collegeId);
    if (!college) throw new HttpError(404, "College not found");
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    res.json({ answer: await admissionAssistant(req.user!.uid, question, college, profile), website: college.website ?? null });
  }),
);

// ── Career guidance (coverage computed in code, narrative from AI)
aiRouter.get(
  "/career/paths",
  asyncHandler(async (req, res) => {
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    res.json({ results: await pathsWithCoverage(profile) });
  }),
);
aiRouter.post(
  "/career/guidance",
  asyncHandler(async (req, res) => {
    const { question } = parseBody(z.object({ question: z.string().max(600).default("") }), req.body);
    const profile = await mustProfile(req.user!.uid);
    const paths = await pathsWithCoverage(profile);
    const out = await careerGuidance(req.user!.uid, question, profile, paths);
    const known = new Set(paths.map((p) => p.id));
    out.paths = out.paths.filter((p) => known.has(p.careerPathId));
    res.json({ guidance: out });
  }),
);

async function pathsWithCoverage(profile: StudentProfile | null) {
  const [paths, skills, courses] = await Promise.all([catalog.careerPaths(), catalog.skills(), catalog.courses()]);
  const done = new Set(profile?.skills.filter((s) => s.status === "completed").map((s) => s.id) ?? []);
  const name = new Map(skills.map((s) => [s.id, s.name]));
  return paths.map((p) => {
    const have = p.requiredSkills.filter((s) => done.has(s));
    return {
      ...p,
      coverage: p.requiredSkills.length ? Math.round((have.length / p.requiredSkills.length) * 100) : 0,
      haveSkills: have.map((s) => name.get(s) ?? s),
      missingSkills: p.requiredSkills.filter((s) => !done.has(s)).map((s) => ({ id: s, name: name.get(s) ?? s })),
      courses: courses.filter((c) => c.skills.some((s) => p.requiredSkills.includes(s) && !done.has(s))).slice(0, 4).map((c) => ({ id: c.id, title: c.title, pricing: c.pricing, url: c.url, platform: c.platform })),
    };
  });
}

// ── Interview preparation
aiRouter.post(
  "/interview/questions",
  asyncHandler(async (req, res) => {
    const input = parseBody(
      z.object({
        role: z.string().min(2).max(80),
        company: z.string().max(80).nullable().optional(),
        types: z.array(z.enum(["technical", "coding", "hr", "aptitude"])).min(1),
        count: z.number().int().min(3).max(10).default(5),
      }),
      req.body,
    );
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    res.json(await interviewQuestions(req.user!.uid, input, profile));
  }),
);
aiRouter.post(
  "/interview/feedback",
  asyncHandler(async (req, res) => {
    const input = parseBody(z.object({ question: z.string().max(1000), answer: z.string().min(10).max(4000), role: z.string().max(80) }), req.body);
    res.json(await answerFeedback(req.user!.uid, input.question, input.answer, input.role));
  }),
);

// ── Financial planner (pure maths, no AI)
aiRouter.post(
  "/finance/calculate",
  asyncHandler(async (req, res) => {
    const plan = parseBody(financePlanSchema, req.body);
    res.json({ result: calculatePlan(plan) });
  }),
);
aiRouter.put(
  "/finance/plan",
  asyncHandler(async (req, res) => {
    const plan = parseBody(financePlanSchema.extend({ collegeId: z.string().optional() }), req.body);
    await db.update(Collections.profiles, req.user!.uid, { financePlan: plan, updatedAt: nowIso() });
    res.json({ ok: true });
  }),
);
aiRouter.get(
  "/finance/plan",
  asyncHandler(async (req, res) => {
    const p = await db.get<any>(Collections.profiles, req.user!.uid);
    res.json({ plan: p?.financePlan ?? null });
  }),
);

// ── Opportunities: cached results + live Scrapingdog Google Jobs search
aiRouter.get(
  "/opportunities",
  asyncHandler(async (req, res) => {
    const kind = typeof req.query.kind === "string" ? req.query.kind : undefined;
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    let rows = await db.list<Opportunity>(Collections.opportunities, { orderBy: { field: "source.fetchedAt", direction: "desc" }, limit: 200 });
    if (kind === "internship" || kind === "job") rows = rows.filter((r) => r.kind === kind);
    res.json({ results: rows.map((o) => withMatch(o, profile)) });
  }),
);
/** Starts a search (or returns fresh cached results at once). The client polls the status route while it runs. */
aiRouter.post(
  "/opportunities/search",
  asyncHandler(async (req, res) => {
    const { query } = parseBody(z.object({ query: z.string().trim().min(3).max(120) }), req.body);
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    const cached = await cachedJobSearch(query);
    if (cached && cached.results.length) return res.json({ status: "done", fromCache: true, fetchedAt: cached.fetchedAt, query, results: cached.results.map((o) => withMatch(o, profile)) });
    if (!env.scrapingdogConfigured && !env.webSearchConfigured) throw new HttpError(503, "Live job search is not available right now.", "jobs_unavailable");
    const s = startJobSearch(query, req.user!.uid);
    res.json({ id: s.id, status: s.status, query });
  }),
);
aiRouter.get(
  "/opportunities/search/:id",
  asyncHandler(async (req, res) => {
    const s = jobSearchStatus(String(req.params.id));
    if (!s) throw new HttpError(404, "This search has expired. Search again.", "search_expired");
    const profile = s.status === "running" ? null : await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    res.json({ status: s.status, query: s.query, source: s.source, fromCache: s.fromCache ?? false, fetchedAt: s.finishedAt, error: s.error, results: (s.results ?? []).map((o) => withMatch(o, profile)) });
  }),
);

/** Transparent matching: lists matched and missing skills. No single "objective" match percentage. */
function withMatch(o: Opportunity, profile: StudentProfile | null) {
  const done = new Set(profile?.skills.filter((s) => s.status === "completed").map((s) => s.id) ?? []);
  const learning = new Set(profile?.skills.filter((s) => s.status === "learning").map((s) => s.id) ?? []);
  const locs = (profile?.career.preferredLocations ?? []).map((l) => l.toLowerCase());
  const remote = /remote|work from home/i.test(`${o.location} ${o.extensions.join(" ")}`);
  const experience = o.extensions.find((e) => /year|experience|fresher/i.test(e)) ?? null;
  return {
    ...o,
    match: {
      matchedSkills: o.skillsDetected.filter((s) => done.has(s)),
      learningSkills: o.skillsDetected.filter((s) => learning.has(s)),
      missingSkills: o.skillsDetected.filter((s) => !done.has(s) && !learning.has(s)),
      location: remote ? "remote" : locs.some((l) => o.location.toLowerCase().includes(l)) ? "preferred" : locs.length ? "other" : "unknown",
      experienceNote: experience,
      note: "Skills are detected from the listing text by keyword. Read the full listing before applying.",
    },
  };
}
