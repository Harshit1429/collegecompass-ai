import { Router } from "express";
import { z, type ZodType } from "zod";
import { Collections, db } from "../db";
import { asyncHandler, HttpError, nowIso, parseBody } from "../lib/http";
import { requireAuth } from "../middleware/auth";
import { catalog } from "../services/catalog";
import { coursesForSkill, detectTrack, orderedTrackSkills } from "../services/journey";
import { generateRoadmap, projectPlan } from "../services/ai/services";
import { env } from "../config/env";
import type { College, StudentProfile } from "../types/domain";
import { randomUUID } from "crypto";

export const trackerRouter = Router();
trackerRouter.use(requireAuth);

/** Generic per-user CRUD for tracker collections. Ownership is enforced on every read/write. */
function ownedCrud<T extends object>(path: string, collection: string, create: ZodType<T>, update: ZodType<Partial<T>>) {
  trackerRouter.get(
    `/${path}`,
    asyncHandler(async (req, res) => {
      const rows = await db.list(collection, { where: [["uid", "==", req.user!.uid]], orderBy: { field: "updatedAt", direction: "desc" } });
      res.json({ results: rows });
    }),
  );
  trackerRouter.post(
    `/${path}`,
    asyncHandler(async (req, res) => {
      const data = parseBody(create, req.body);
      const now = nowIso();
      const id = await db.add(collection, { ...data, uid: req.user!.uid, createdAt: now, updatedAt: now });
      res.status(201).json({ id, ...data });
    }),
  );
  trackerRouter.patch(
    `/${path}/:id`,
    asyncHandler(async (req, res) => {
      const row = await db.get<{ uid: string }>(collection, String(req.params.id));
      if (!row || row.uid !== req.user!.uid) throw new HttpError(404, "Not found");
      const parsed = parseBody(update, req.body) as Record<string, unknown>;
      // Only fields actually sent: schema defaults must never overwrite saved values on a partial update.
      const sent = new Set(Object.keys((req.body ?? {}) as object));
      const data = Object.fromEntries(Object.entries(parsed).filter(([k]) => sent.has(k)));
      await db.update(collection, String(req.params.id), { ...data, updatedAt: nowIso() });
      res.json({ ...row, ...data });
    }),
  );
  trackerRouter.delete(
    `/${path}/:id`,
    asyncHandler(async (req, res) => {
      const row = await db.get<{ uid: string }>(collection, String(req.params.id));
      if (!row || row.uid !== req.user!.uid) throw new HttpError(404, "Not found");
      await db.delete(collection, String(req.params.id));
      res.status(204).end();
    }),
  );
}

// ── Saved items (colleges, courses, opportunities)
const saved = z.object({ type: z.enum(["college", "course", "opportunity"]), refId: z.string().max(80), note: z.string().max(500).optional() });
ownedCrud("saved", Collections.saved, saved, saved.partial());

// ── Application tracker
const application = z.object({
  opportunityId: z.string().optional(),
  title: z.string().min(1).max(120),
  company: z.string().min(1).max(120),
  link: z.string().url().optional().or(z.literal("")),
  stage: z.enum(["saved", "applied", "assessment", "interview", "offer", "rejected", "withdrawn"]).default("saved"),
  appliedOn: z.string().optional(),
  deadline: z.string().optional(),
  notes: z.string().max(2000).optional(),
  outcome: z.string().max(200).optional(),
});
ownedCrud("applications", Collections.applications, application, application.partial());

// ── Admission tracker (college-specific steps the student edits; template is labelled generic)
const step = z.object({ id: z.string(), title: z.string().trim().min(1).max(200), done: z.boolean(), dueDate: z.string().optional(), note: z.string().max(500).optional() });
const admission = z.object({ collegeId: z.string(), collegeName: z.string().max(200), course: z.string().max(60).default("BCA"), website: z.string().max(300).optional(), steps: z.array(step).max(40), templateNotice: z.string().optional() });
ownedCrud("admission-trackers", Collections.admissionTrackers, admission, admission.partial());

trackerRouter.get(
  "/admission-template/:collegeId",
  asyncHandler(async (req, res) => {
    const college = (await catalog.colleges()).find((c) => c.id === req.params.collegeId || c.slug === req.params.collegeId);
    if (!college) throw new HttpError(404, "College not found");
    const wanted = typeof req.query.course === "string" ? req.query.course : null;
    const course = college.courses.find((x) => x.name === wanted) ?? college.courses[0];
    res.json({
      collegeId: college.id,
      collegeName: college.name,
      course: course?.name ?? wanted ?? "BCA",
      courses: college.courses.map((x) => x.name),
      website: college.website,
      steps: admissionTemplate(college, course?.name ?? wanted ?? undefined),
      templateNotice: TEMPLATE_NOTICE,
    });
  }),
);

const TEMPLATE_NOTICE =
  "This is a starting checklist, not this college's official procedure. Edit, remove or add steps to match what the college publishes.";

function admissionTemplate(c: College, courseName?: string) {
  const course = c.courses.find((x) => x.name === courseName) ?? c.courses[0];
  const exams = (course?.entranceExams ?? []).slice(0, 3).map((e) => e.slice(0, 40));
  const titles = [
    "Check eligibility on the official website",
    `Choose ${course?.name ?? "your course"} and specialisation`,
    ...(exams.length ? [`Register for ${exams.join(" / ")}`] : []),
    "Fill the online application form",
    "Upload documents",
    "Pay the application fee",
    c.institutionType === "affiliated-college" ? "Check merit list / university counselling" : "Attend counselling or interview (if required)",
    "Check admission result",
    "Pay first fee instalment",
    "Document verification",
    "Confirm enrollment",
  ];
  return titles.map((title) => ({ id: randomUUID(), title, done: false }));
}

// ── Projects
const milestone = z.object({ id: z.string(), title: z.string().max(160), done: z.boolean(), dueDate: z.string().optional() });
const project = z.object({
  title: z.string().min(1).max(120),
  templateId: z.string().optional(),
  level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  status: z.enum(["idea", "building", "done"]).default("idea"),
  repoUrl: z.string().url().optional().or(z.literal("")),
  skills: z.array(z.string()).max(20).default([]),
  milestones: z.array(milestone).max(40).default([]),
  notes: z.string().max(4000).optional(),
  plan: z.any().optional(),
});
ownedCrud("projects", Collections.projects, project, project.partial());

trackerRouter.post(
  "/projects/plan",
  asyncHandler(async (req, res) => {
    const input = parseBody(z.object({ idea: z.string().min(3).max(300), level: z.enum(["beginner", "intermediate", "advanced"]), templateId: z.string().optional() }), req.body);
    const profile = await db.get<StudentProfile>(Collections.profiles, req.user!.uid);
    const template = input.templateId ? (await catalog.projectTemplates()).find((t) => t.id === input.templateId) : undefined;
    res.json({ plan: await projectPlan(req.user!.uid, input, profile, template) });
  }),
);

// ── Learning roadmaps
const roadmapItem = z.object({ id: z.string(), label: z.string(), skillId: z.string().nullable(), done: z.boolean() });
const roadmapStage = z.object({
  title: z.string(),
  objective: z.string(),
  estimatedHours: z.number(),
  items: z.array(roadmapItem),
  assignments: z.array(z.string()),
  project: z.string(),
  assessment: z.string(),
  courseIds: z.array(z.string()),
});
const roadmapUpdate = z.object({
  hoursPerWeek: z.number().min(1).max(80),
  notes: z.string().max(5000),
  stages: z.array(roadmapStage),
  goalDate: z.string().nullable(),
});
trackerRouter.get(
  "/roadmaps",
  asyncHandler(async (req, res) => {
    res.json({ results: await db.list(Collections.roadmaps, { where: [["uid", "==", req.user!.uid]], orderBy: { field: "updatedAt", direction: "desc" } }) });
  }),
);
trackerRouter.patch(
  "/roadmaps/:id",
  asyncHandler(async (req, res) => {
    const row = await db.get<{ uid: string }>(Collections.roadmaps, String(req.params.id));
    if (!row || row.uid !== req.user!.uid) throw new HttpError(404, "Not found");
    const data = parseBody(roadmapUpdate.partial(), req.body);
    await db.update(Collections.roadmaps, String(req.params.id), { ...data, updatedAt: nowIso() });
    res.json({ ...row, ...data });
  }),
);
trackerRouter.delete(
  "/roadmaps/:id",
  asyncHandler(async (req, res) => {
    const row = await db.get<{ uid: string }>(Collections.roadmaps, String(req.params.id));
    if (!row || row.uid !== req.user!.uid) throw new HttpError(404, "Not found");
    await db.delete(Collections.roadmaps, String(req.params.id));
    res.status(204).end();
  }),
);

/**
 * Generates a roadmap. With OpenAI: AI designs stages mapped to catalog skills; the backend attaches
 * only verified catalog courses. Without OpenAI: a deterministic roadmap from the skill graph.
 */
trackerRouter.post(
  "/roadmaps/generate",
  asyncHandler(async (req, res) => {
    const { goal, hoursPerWeek } = parseBody(z.object({ goal: z.string().min(3).max(200), hoursPerWeek: z.number().min(1).max(80).optional() }), req.body);
    const uid = req.user!.uid;
    const profile = await db.get<StudentProfile>(Collections.profiles, uid);
    const [skills, courses] = await Promise.all([catalog.skills(), catalog.courses()]);
    const track = detectTrack(goal);
    const completed = new Set(profile?.skills.filter((s) => s.status === "completed").map((s) => s.id) ?? []);
    const budget = profile?.financial.monthlyLearningBudget ?? 0;
    const skillName = new Map(skills.map((s) => [s.id, s.name]));
    const pickCourses = (ids: string[]) => [
      ...new Set(ids.flatMap((id) => {
        const c = coursesForSkill(id, courses, budget);
        return [...c.free, ...c.paid].map((x) => x.id);
      })),
    ].slice(0, 5);

    let stages: z.infer<typeof roadmapStage>[];
    let summary: string;
    let milestones: string[];
    let generatedBy: "ai" | "skill-graph";

    if (env.aiConfigured) {
      const ai = await generateRoadmap(uid, goal, profile, skills, track);
      const known = new Set(skills.map((s) => s.id));
      stages = ai.stages.map((st) => {
        const ids = st.skillIds.filter((id) => known.has(id) && !completed.has(id));
        return {
          title: st.title,
          objective: st.objective,
          estimatedHours: Math.max(1, Math.round(st.estimatedHours)),
          items: [
            ...ids.map((id) => ({ id: randomUUID(), label: skillName.get(id)!, skillId: id, done: false })),
            ...st.extraTopics.map((t) => ({ id: randomUUID(), label: t, skillId: null, done: false })),
          ],
          assignments: st.assignments,
          project: st.project,
          assessment: st.assessment,
          courseIds: pickCourses(ids),
        };
      });
      summary = ai.summary;
      milestones = ai.milestones;
      generatedBy = "ai";
    } else {
      const ordered = orderedTrackSkills(skills, track ?? "fullstack", profile?.academic.currentYear ?? 1, completed).filter((s) => !completed.has(s.id));
      const chunks: (typeof ordered)[] = [];
      for (let i = 0; i < ordered.length; i += 4) chunks.push(ordered.slice(i, i + 4));
      stages = chunks.slice(0, 7).map((chunk, i) => ({
        title: `Stage ${i + 1}: ${chunk[0].name}${chunk.length > 1 ? ` → ${chunk[chunk.length - 1].name}` : ""}`,
        objective: `Learn ${chunk.map((c) => c.name).join(", ")}.`,
        estimatedHours: chunk.reduce((s, c) => s + c.estimatedHours, 0),
        items: chunk.map((c) => ({ id: randomUUID(), label: c.name, skillId: c.id, done: false })),
        assignments: chunk.map((c) => `Build a small exercise that uses ${c.name}.`),
        project: `Mini project combining ${chunk.map((c) => c.name).slice(0, 2).join(" and ")}.`,
        assessment: "Explain each topic aloud and complete the exercises without notes.",
        courseIds: pickCourses(chunk.map((c) => c.id)),
      }));
      summary = `A prerequisite-ordered path generated from the CollegeCompass skill graph for "${goal}". AI personalisation is not switched on for this server.`;
      milestones = stages.map((s) => `Finish ${s.title}`);
      generatedBy = "skill-graph";
    }

    const now = nowIso();
    const doc = {
      uid,
      goal,
      track,
      summary,
      milestones,
      stages,
      hoursPerWeek: hoursPerWeek ?? profile?.availability.hoursPerWeek ?? 10,
      notes: "",
      goalDate: null,
      generatedBy,
      createdAt: now,
      updatedAt: now,
    };
    const id = await db.add(Collections.roadmaps, doc);
    res.status(201).json({ id, ...doc });
  }),
);
