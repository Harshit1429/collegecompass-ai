import { Router } from "express";
import { z } from "zod";
import { Collections, db } from "../db";
import { asyncHandler, HttpError, nowIso, parseBody } from "../lib/http";
import { requireAuth } from "../middleware/auth";
import { catalog } from "../services/catalog";
import { buildJourney, STAGE_COPY, stageFor } from "../services/journey";
import { journeyInsight } from "../services/ai/services";
import { summarizeCollege } from "../services/facts";
import type { Opportunity, StudentProfile } from "../types/domain";

export const meRouter = Router();
meRouter.use(requireAuth);

const pct = z.number().min(0).max(100).nullable().optional();

const profileSchema = z.object({
  name: z.string().min(1).max(80),
  location: z.object({ city: z.string().max(60).optional(), state: z.string().max(60).optional() }).optional(),
  preferredLanguage: z.string().max(30).optional(),
  status: z.enum(["pre-admission", "in-college", "graduate"]),
  academic: z
    .object({
      currentQualification: z.string().max(60).optional(),
      class10Percent: pct,
      class12Percent: pct,
      degree: z.string().max(40).optional(),
      university: z.string().max(120).optional(),
      college: z.string().max(120).optional(),
      specialization: z.string().max(80).optional(),
      degreeDurationYears: z.number().int().min(1).max(6).optional(),
      currentYear: z.number().int().min(1).max(6).nullable().optional(),
      currentSemester: z.number().int().min(1).max(12).nullable().optional(),
      cgpa: z.number().min(0).max(10).nullable().optional(),
      targetCourse: z.string().max(40).optional(),
    })
    .default({}),
  preferences: z
    .object({ learningStyle: z.string().max(40).optional(), interests: z.array(z.string().max(40)).max(20).optional(), preferredDomains: z.array(z.string().max(40)).max(10).optional() })
    .default({}),
  financial: z
    .object({
      monthlyLearningBudget: z.number().min(0).nullable().optional(),
      preferFree: z.boolean().optional(),
      willingToPayForCertificates: z.boolean().optional(),
      totalEducationBudget: z.number().min(0).nullable().optional(),
      needsScholarship: z.boolean().optional(),
      needsHostel: z.boolean().optional(),
    })
    .default({}),
  career: z
    .object({
      targetRoles: z.array(z.string().max(60)).max(10).optional(),
      targetTrack: z.string().max(30).optional(),
      preferredLocations: z.array(z.string().max(60)).max(10).optional(),
      workMode: z.enum(["remote", "office", "hybrid", "any"]).optional(),
      higherEducationInterest: z.boolean().optional(),
      entrepreneurialInterest: z.boolean().optional(),
    })
    .default({}),
  availability: z.object({ hoursPerWeek: z.number().min(1).max(80) }).default({ hoursPerWeek: 10 }),
  skills: z.array(z.object({ id: z.string(), status: z.enum(["learning", "completed"]) })).max(200).default([]),
  priorities: z.object({ placements: z.number(), fees: z.number(), accreditation: z.number(), location: z.number() }).optional(),
});

meRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    res.json({ user: req.user, profile });
  }),
);

meRouter.put(
  "/me/profile",
  asyncHandler(async (req, res) => {
    const input = parseBody(profileSchema, req.body);
    const existing = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    const now = nowIso();
    const profile: StudentProfile = {
      ...(existing ?? {}),
      ...input,
      uid: req.user!.uid,
      email: req.user!.email,
      skills: input.skills.map((s) => ({ ...s, updatedAt: now })),
      dsaProgress: existing?.dsaProgress ?? {},
      onboardingComplete: true,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await db.set(Collections.profiles, req.user!.uid, profile);
    res.json({ profile });
  }),
);

meRouter.patch(
  "/me/skills",
  asyncHandler(async (req, res) => {
    const { id, status } = parseBody(z.object({ id: z.string(), status: z.enum(["learning", "completed", "none"]) }), req.body);
    const profile = await mustProfile(req.user!.uid);
    const others = profile.skills.filter((s) => s.id !== id);
    profile.skills = status === "none" ? others : [...others, { id, status, updatedAt: nowIso() }];
    await db.update(Collections.profiles, profile.uid, { skills: profile.skills, updatedAt: nowIso() });
    res.json({ skills: profile.skills });
  }),
);

meRouter.patch(
  "/me/dsa",
  asyncHandler(async (req, res) => {
    const { topic, status } = parseBody(z.object({ topic: z.string().max(60), status: z.enum(["not-started", "in-progress", "done"]) }), req.body);
    const profile = await mustProfile(req.user!.uid);
    const dsaProgress = { ...(profile.dsaProgress ?? {}), [topic]: status };
    await db.update(Collections.profiles, profile.uid, { dsaProgress, updatedAt: nowIso() });
    res.json({ dsaProgress });
  }),
);

meRouter.get(
  "/me/journey",
  asyncHandler(async (req, res) => {
    const profile = await mustProfile(req.user!.uid);
    const [skills, courses] = await Promise.all([catalog.skills(), catalog.courses()]);
    res.json({ journey: buildJourney(profile, skills, courses) });
  }),
);

meRouter.post(
  "/me/journey/insight",
  asyncHandler(async (req, res) => {
    const profile = await mustProfile(req.user!.uid);
    const [skills, courses] = await Promise.all([catalog.skills(), catalog.courses()]);
    const journey = buildJourney(profile, skills, courses);
    const insight = await journeyInsight(req.user!.uid, profile, journey);
    const known = new Set(courses.map((c) => c.id));
    // Drop any course id the model produced that is not in our catalog.
    insight.recommendedCourseIds = insight.recommendedCourseIds.filter((id) => known.has(id));
    res.json({ insight, courses: courses.filter((c) => insight.recommendedCourseIds.includes(c.id)) });
  }),
);

/** Stage-aware dashboard: a first-year student, a final-year student and an applicant see different sections. */
meRouter.get(
  "/me/dashboard",
  asyncHandler(async (req, res) => {
    const uid = req.user!.uid;
    const profile = await db.get<StudentProfile>(Collections.profiles, uid);
    if (!profile) return res.json({ needsOnboarding: true });
    const stage = stageFor(profile);
    const [skills, courses, colleges, roadmaps, projects, applications, admissions, saved] = await Promise.all([
      catalog.skills(),
      catalog.courses(),
      catalog.colleges(),
      db.list<any>(Collections.roadmaps, { where: [["uid", "==", uid]] }),
      db.list<any>(Collections.projects, { where: [["uid", "==", uid]] }),
      db.list<any>(Collections.applications, { where: [["uid", "==", uid]] }),
      db.list<any>(Collections.admissionTrackers, { where: [["uid", "==", uid]] }),
      db.list<any>(Collections.saved, { where: [["uid", "==", uid]] }),
    ]);

    const deadlines = [
      ...applications.filter((a) => a.deadline).map((a) => ({ label: `${a.title} — ${a.company}`, date: a.deadline, kind: "application", route: "/app/opportunities" })),
      ...admissions.flatMap((t) =>
        (t.steps ?? []).filter((s: any) => s.dueDate && !s.done).map((s: any) => ({ label: `${t.collegeName}: ${s.title}`, date: s.dueDate, kind: "admission", route: "/app/admission" })),
      ),
      ...projects.flatMap((p) => (p.milestones ?? []).filter((m: any) => m.dueDate && !m.done).map((m: any) => ({ label: `${p.title}: ${m.title}`, date: m.dueDate, kind: "project", route: "/app/projects" }))),
    ]
      .filter((d) => Date.parse(d.date) >= Date.now() - 86400_000)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 6);

    const savedColleges = saved
      .filter((s) => s.type === "college")
      .map((s) => colleges.find((c) => c.id === s.refId))
      .filter(Boolean)
      .map((c) => summarizeCollege(c!));

    const base = {
      stage,
      stageCopy: STAGE_COPY[stage],
      profile: { name: profile.name, status: profile.status, academic: profile.academic, career: profile.career, availability: profile.availability },
      deadlines,
      savedColleges,
      counts: { roadmaps: roadmaps.length, projects: projects.length, applications: applications.length, savedColleges: savedColleges.length },
    };

    if (stage === "discover" || stage === "enroll") {
      return res.json({
        ...base,
        admissions: admissions.map((t) => ({ id: t.id, collegeName: t.collegeName, done: (t.steps ?? []).filter((s: any) => s.done).length, total: (t.steps ?? []).length })),
      });
    }

    const journey = buildJourney(profile, skills, courses);
    const apps = applications.reduce<Record<string, number>>((acc, a) => ((acc[a.stage] = (acc[a.stage] ?? 0) + 1), acc), {});
    const opps = await db.list<Opportunity>(Collections.opportunities, { limit: 50 });
    const have = new Set(profile.skills.filter((s) => s.status === "completed").map((s) => s.id));
    const topOpps = opps
      .map((o) => ({ ...o, matched: o.skillsDetected.filter((s) => have.has(s)).length }))
      .sort((a, b) => b.matched - a.matched)
      .slice(0, 3);

    const dsaTopics = Object.values(profile.dsaProgress ?? {});
    res.json({
      ...base,
      journey: {
        track: journey.track,
        trackLabel: journey.trackLabel,
        yearFocus: journey.yearFocus,
        nextSkills: journey.nextSkills.slice(0, 5),
        progress: journey.progress,
        timeline: journey.timeline,
        phases: journey.phases.slice(0, 2),
        categoryProgress: summarizeByCategory(journey.skills, skills),
      },
      roadmaps: roadmaps.map((r) => ({ id: r.id, goal: r.goal, done: countDone(r), total: countTotal(r) })),
      projects: projects.map((p) => ({ id: p.id, title: p.title, status: p.status, done: (p.milestones ?? []).filter((m: any) => m.done).length, total: (p.milestones ?? []).length })),
      applicationsByStage: apps,
      opportunities: topOpps,
      dsa: { done: dsaTopics.filter((s) => s === "done").length, inProgress: dsaTopics.filter((s) => s === "in-progress").length },
    });
  }),
);

function summarizeByCategory(planned: ReturnType<typeof buildJourney>["skills"], skills: { id: string; category: string }[]) {
  const cat = new Map(skills.map((s) => [s.id, s.category]));
  const out: Record<string, { completed: number; total: number }> = {};
  for (const p of planned) {
    const c = cat.get(p.id) ?? "other";
    out[c] ??= { completed: 0, total: 0 };
    out[c].total++;
    if (p.status === "completed") out[c].completed++;
  }
  return Object.entries(out).map(([category, v]) => ({ category, ...v }));
}

const countDone = (r: any) => (r.stages ?? []).reduce((s: number, st: any) => s + (st.items ?? []).filter((i: any) => i.done).length, 0);
const countTotal = (r: any) => (r.stages ?? []).reduce((s: number, st: any) => s + (st.items ?? []).length, 0);

export async function mustProfile(uid: string) {
  const profile = await db.get<StudentProfile>(Collections.profiles, uid);
  if (!profile) throw new HttpError(409, "Complete onboarding first.", "onboarding_required");
  return profile;
}
