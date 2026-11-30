import { Router, type Request } from "express";
import { createHash } from "crypto";
import { z } from "zod";
import { env } from "../config/env";
import { Collections, db } from "../db";
import { asyncHandler, HttpError, parseBody } from "../lib/http";
import { optionalAuth } from "../middleware/auth";
import rateLimit from "express-rate-limit";
import { learningResources } from "../services/learning";
import { catalog } from "../services/catalog";
import { DIMENSION_LABEL, DIMENSIONS, FINDER_METHOD, finderInputSchema, scoreDegree, studentProfile } from "../services/courseFinder";
import { assistantAnswer, courseFinderNarrative } from "../services/ai/services";
import { retrieve, type Doc } from "../services/retrieval";
import { summarizeCollege } from "../services/facts";
import { STREAM_LABEL } from "../seed/degrees";
import { seedScholarships } from "../seed/scholarships";
import type { StudentProfile } from "../types/domain";

export const discoverRouter = Router();

discoverRouter.get("/scholarships", (_req, res) => {
  res.json({ results: seedScholarships, checkedOn: "2026-11-30", portals: [
    { label: "National Scholarship Portal (central and many state schemes)", url: "https://scholarships.gov.in/" },
    { label: "myScheme (search government schemes)", url: "https://www.myscheme.gov.in/" },
  ] });
});

discoverRouter.get(
  "/degrees",
  asyncHandler(async (_req, res) => {
    res.json({ results: await catalog.degrees(), dimensions: DIMENSIONS.map((d) => ({ key: d, label: DIMENSION_LABEL[d] })), streams: STREAM_LABEL });
  }),
);

/** Which course should I choose? Deterministic scores; optional AI explanation for signed-in users. */
discoverRouter.post(
  "/course-finder",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const input = parseBody(finderInputSchema.extend({ withAI: z.boolean().default(true) }), req.body);
    const degrees = await catalog.degrees();
    if (!degrees.length) throw new HttpError(503, "Degree data is not seeded. Run npm run seed.", "not_seeded");
    const you = studentProfile(input);
    const colleges = await catalog.colleges();
    const ranked = degrees
      .map((d) => {
        const s = scoreDegree(d, input, you);
        const collegeCount = colleges.filter((c) => !c.excluded && c.courses.some((x) => x.name.toLowerCase() === d.name.toLowerCase())).length;
        return { ...s, degree: d, collegeCount };
      })
      .sort((a, b) => {
        const elig = (x: typeof a) => (x.eligibility === "no" ? 1 : 0);
        return elig(a) - elig(b) || b.score - a.score;
      });

    let narrative = null;
    let aiStatus: "used" | "not-configured" | "sign-in-required" | "failed" | "skipped" = "skipped";
    if (input.withAI) {
      if (!env.aiConfigured) aiStatus = "not-configured";
      else if (!req.user) aiStatus = "sign-in-required";
      else {
        try {
          narrative = await courseFinderNarrative(
            req.user.uid,
            { ...input, stream: STREAM_LABEL[input.stream] },
            ranked.slice(0, 4).map((r) => ({ id: r.degreeId, name: r.degree.name, score: r.score, eligibility: r.eligibility, criteria: r.criteria, summary: r.degree.summary, suitsYouIf: r.degree.suitsYouIf, thinkTwiceIf: r.degree.thinkTwiceIf })),
          );
          aiStatus = "used";
        } catch (e) {
          console.error("[course-finder] AI failed:", (e as Error).message);
          aiStatus = "failed";
        }
      }
    }
    res.json({ you, method: FINDER_METHOD, results: ranked, narrative, aiStatus });
  }),
);

// ───────────────────────── Floating assistant (works signed-out and without OpenAI) ─────────────────────────

const ANON_DAILY_LIMIT = 15;
const ipHash = (req: Request) => createHash("sha256").update(String(req.ip ?? "unknown")).digest("hex").slice(0, 16);

const ROUTES: { test: RegExp; label: string; route: string }[] = [
  { test: /which course|choose (a )?course|confus|bca or|btech or|bsc or|bba|bcom|stream/i, label: "Open the course finder", route: "/course-finder" },
  { test: /compare|vs\.?|versus|difference between/i, label: "Compare colleges", route: "/compare" },
  { test: /college|fee|placement|package|admission|jaipur|hostel|naac/i, label: "Browse colleges", route: "/colleges" },
  { test: /course|learn|tutorial|free|certificat/i, label: "Find courses", route: "/courses" },
  { test: /roadmap|become a|path to|how to become/i, label: "Build a roadmap", route: "/app/roadmap" },
  { test: /intern|job|opening|hiring/i, label: "Internships and jobs", route: "/app/opportunities" },
  { test: /interview|placement prep|aptitude|dsa/i, label: "Interview practice", route: "/app/interview" },
  { test: /mca|msc|mba|higher stud|career/i, label: "Career and higher education", route: "/app/career" },
  { test: /cost|budget|loan|scholarship|afford/i, label: "Financial planner", route: "/app/finance" },
];

function docRoute(d: Doc): string | undefined {
  const [type, id] = d.id.split(":");
  if (type === "college") return `/colleges/${id}`;
  if (type === "course") return `/courses/${id}`;
  if (type === "degree") return `/course-finder`;
  if (type === "career") return `/app/career`;
  if (type === "opportunity") return `/app/opportunities`;
  if (type === "skill") return `/app/journey`;
  return undefined;
}

discoverRouter.post(
  "/assistant/quick",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const input = parseBody(
      z.object({
        question: z.string().min(2).max(800),
        page: z.string().max(200).optional(),
        history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(10).default([]),
      }),
      req.body,
    );
    const signedIn = !!req.user;
    const uid = req.user?.uid ?? `anon_${ipHash(req)}`;
    const profile = signedIn ? await db.get<StudentProfile>(Collections.profiles, uid) : null;

    // Page awareness: the college or course being viewed is always retrieved first.
    const pinned: Doc[] = [];
    const colMatch = input.page?.match(/\/colleges\/([a-z0-9-]+)/);
    if (colMatch) {
      const c = (await catalog.colleges()).find((x) => x.slug === colMatch[1]);
      if (c) {
        const s = summarizeCollege(c);
        pinned.push({ id: `college:${c.id}`, type: "college", title: c.name, url: c.website, snippet: `The college you're viewing. BCA fee ${s.programmeFee ? `₹${s.programmeFee.toLocaleString("en-IN")}` : "not available"}${s.hostelAnnual ? `, hostel ₹${s.hostelAnnual.toLocaleString("en-IN")}/year` : ""}${s.medianLPA ? `, median package ₹${s.medianLPA} LPA` : ", no median package published"}${s.conflicts.length ? `; sources disagree on ${s.conflicts.join(", ")}` : ""}.`, content: `Currently viewed college. ${c.name}, ${c.city}. BCA programme fee ${s.programmeFee ?? "unknown"} INR; hostel/yr ${s.hostelAnnual ?? "unknown"}; median ${s.medianLPA ?? "not published"} LPA; accreditation ${s.accreditation ?? "not listed"}; min class 12 ${s.minClass12Percent ?? "not published"}%; sources disagree on: ${s.conflicts.join(", ") || "nothing"}. Mostly third-party figures, unverified.` });
      }
    }
    const docs = [...pinned, ...(await retrieve(`${input.question} ${profile?.academic.degree ?? ""}`, 7)).filter((d) => !pinned.some((p) => p.id === d.id))].slice(0, 8);
    const intents = ROUTES.filter((r) => r.test.test(input.question)).slice(0, 2).map(({ label, route }) => ({ label, route }));

    if (env.aiConfigured) {
      if (!signedIn) {
        const day = new Date().toISOString().slice(0, 10);
        const key = `${uid}_${day}`;
        const used = (await db.get<{ requests: number }>(Collections.aiUsage, key))?.requests ?? 0;
        if (used >= ANON_DAILY_LIMIT) throw new HttpError(429, "You've reached today's limit for guest questions. Create a free account to keep asking.", "ai_limit");
      }
      const out = await assistantAnswer(uid, input.question, profile, docs, input.history);
      const cited = docs.filter((d) => out.citedSourceIds.includes(d.id)).map((d) => ({ id: d.id, type: d.type, title: d.title, url: d.url, route: docRoute(d) }));
      return res.json({ mode: "ai", answer: out.answer, sources: cited, actions: out.suggestedActions.length ? out.suggestedActions : intents, missing: out.missingInformation, signedIn });
    }

    // No OpenAI key yet: answer from search results only, and say so plainly.
    const top = docs.slice(0, 4);
    const answer = top.length
      ? `AI answers aren't switched on for this site yet, so here's what I found in CollegeCompass for your question:\n\n${top.map((d) => `- **${d.title}**: ${d.snippet ?? firstSentence(d.content)}`).join("\n")}`
      : "AI answers aren't switched on for this site yet, and I couldn't find a close match in CollegeCompass data. Try one of the pages below.";
    res.json({
      mode: "search",
      answer,
      sources: top.map((d) => ({ id: d.id, type: d.type, title: d.title, url: d.url, route: docRoute(d) })),
      actions: intents.length ? intents : [{ label: "Browse colleges", route: "/colleges" }, { label: "Open the course finder", route: "/course-finder" }],
      missing: [],
      signedIn,
    });
  }),
);

function firstSentence(s: string) {
  const clean = s.replace(/^Currently viewed college\.\s*/, "");
  const m = clean.match(/^(.{20,220}?[.;])\s/);
  return (m ? m[1] : clean.slice(0, 200)).trim();
}

// ───────────────────────── Live learning resources (YouTube + web courses) ─────────────────────────
const learningLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });
discoverRouter.get(
  "/learning/resources",
  learningLimiter,
  asyncHandler(async (req, res) => {
    const q = z
      .object({ skill: z.string().max(60).optional(), topic: z.string().trim().min(2).max(80).optional(), lang: z.enum(["en", "hi"]).default("en"), include: z.string().optional() })
      .parse(req.query);
    let topic = q.topic;
    if (q.skill) topic = (await catalog.skills()).find((s) => s.id === q.skill)?.name ?? topic;
    if (!topic) throw new HttpError(400, "Choose a skill or type a topic.");
    const include = (q.include?.split(",").filter((x) => x === "youtube" || x === "web") ?? undefined) as ("youtube" | "web")[] | undefined;
    res.set("Cache-Control", "private, max-age=600");
    res.json(await learningResources(topic, { lang: q.lang, include: include?.length ? include : undefined }));
  }),
);
