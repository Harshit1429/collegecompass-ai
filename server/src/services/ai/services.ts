import { z } from "zod";
import { compact, structured } from "./llm";
import { env } from "../../config/env";
import type { CollegeSummary } from "../facts";
import type { MatchResult } from "../scoring";
import type { CareerPath, College, LearningResource, Skill, StudentProfile } from "../../types/domain";
import type { buildJourney } from "../journey";
import type { ProjectTemplate } from "../../seed/careers";
import { PROGRAMME_NAMES } from "../../seed/india";

/**
 * OpenAI-backed services. Each one receives pre-computed, source-backed CONTEXT from the backend
 * and is only asked for language, reasoning and personalisation — never for facts or arithmetic.
 */

const profileForPrompt = (p: Partial<StudentProfile>) =>
  compact({
    status: p.status,
    location: p.location,
    academic: p.academic,
    career: p.career,
    financial: p.financial,
    availability: p.availability,
    interests: p.preferences?.interests,
    skills: p.skills?.map((s) => `${s.id}:${s.status}`),
  });

// ───────────────────────── CollegeRecommendationService ─────────────────────────
export const collegeNarrativeSchema = z.object({
  overview: z.string(),
  colleges: z.array(
    z.object({
      collegeId: z.string(),
      headline: z.string(),
      advantages: z.array(z.string()),
      disadvantages: z.array(z.string()),
      financialConsiderations: z.string(),
      verifyBeforeApplying: z.array(z.string()),
    }),
  ),
  nextSteps: z.array(z.string()),
});

export async function collegeRecommendationNarrative(
  uid: string,
  request: string,
  ranked: { summary: CollegeSummary; match: MatchResult }[],
) {
  return structured({
    uid,
    feature: "college-recommendation",
    name: "college_recommendation",
    schema: collegeNarrativeSchema,
    system:
      "You explain college matches. Scores were computed by a transparent formula you must not change. Explain each college's trade-offs using only the context. Mention when a figure is from an aggregator, when data is missing, and when placement scope is university-wide rather than course-specific.",
    user: `STUDENT REQUEST: ${request}\n\nCONTEXT (ranked by computed score):\n${compact(
      ranked.map((r) => ({ ...r.summary, score: r.match.score, eligibility: r.match.eligibility, estimatedTotalCost: r.match.estimatedTotalCost, criteria: r.match.criteria })),
    )}`,
  });
}

// ───────────────────────── AdmissionAssistantService ─────────────────────────
export const admissionAnswerSchema = z.object({
  answer: z.string(),
  steps: z.array(z.object({ title: z.string(), detail: z.string(), confirmWithCollege: z.boolean() })),
  documents: z.array(z.string()),
  unknowns: z.array(z.string()),
  sourcesUsed: z.array(z.string()),
});

export async function admissionAssistant(uid: string, question: string, college: College, profile: Partial<StudentProfile> | null) {
  return structured({
    uid,
    feature: "admission-assistant",
    name: "admission_answer",
    schema: admissionAnswerSchema,
    system:
      "You are an admission assistant. Every institution has its own process: never assume a generic process is this college's process. Steps not explicitly supported by context must have confirmWithCollege=true. List the context URLs you relied on in sourcesUsed. Documents may include commonly required items, but say they must be confirmed.",
    user: `QUESTION: ${question}\nSTUDENT: ${profile ? profileForPrompt(profile) : "not signed in"}\nCONTEXT (college record with sources):\n${compact(college)}`,
  });
}

// ───────────────────────── StudentJourneyService ─────────────────────────
export const journeyInsightSchema = z.object({
  headline: z.string(),
  currentSkillAnalysis: z.string(),
  thisSemesterFocus: z.array(z.object({ skillId: z.string(), why: z.string(), weeklyPlan: z.string() })),
  recommendedCourseIds: z.array(z.string()),
  projectIdea: z.object({ title: z.string(), why: z.string() }),
  internshipReadiness: z.string(),
  watchOuts: z.array(z.string()),
});

export async function journeyInsight(uid: string, profile: StudentProfile, journey: ReturnType<typeof buildJourney>) {
  return structured({
    uid,
    feature: "student-journey",
    name: "journey_insight",
    schema: journeyInsightSchema,
    system:
      "You are an academic and career mentor. Use only skillIds and course ids that appear in the context. Respect the student's weekly hours and monthly learning budget; prefer free courses unless budget allows paid ones. Do not promise jobs or internships.",
    user: `STUDENT: ${profileForPrompt(profile)}\nCOMPUTED JOURNEY:\n${compact({
      stage: journey.stage,
      track: journey.track,
      yearFocus: journey.yearFocus,
      nextSkills: journey.nextSkills.map((s) => ({ id: s.id, name: s.name, hours: s.estimatedHours, courses: [...s.courses.free, ...s.courses.paid].map((c) => ({ id: c.id, title: c.title, pricing: c.pricing })) })),
      timeline: journey.timeline,
      progress: journey.progress,
    })}`,
  });
}

// ───────────────────────── LearningRoadmapService ─────────────────────────
export const roadmapSchema = z.object({
  goal: z.string(),
  track: z.string().nullable(),
  summary: z.string(),
  stages: z.array(
    z.object({
      title: z.string(),
      objective: z.string(),
      skillIds: z.array(z.string()),
      extraTopics: z.array(z.string()),
      assignments: z.array(z.string()),
      project: z.string(),
      assessment: z.string(),
      estimatedHours: z.number(),
    }),
  ),
  milestones: z.array(z.string()),
});

export async function generateRoadmap(uid: string, goal: string, profile: StudentProfile | null, skills: Skill[], track: string | null) {
  return structured({
    uid,
    feature: "learning-roadmap",
    name: "learning_roadmap",
    schema: roadmapSchema,
    maxTokens: 3500,
    system:
      "Create a staged learning roadmap. Map topics to skillIds from SKILL CATALOG wherever one fits; put topics with no catalog match in extraTopics. Do not list courses or URLs (the backend attaches verified courses). estimatedHours should be realistic guided-practice hours per stage. Skip skills the student already completed. 4 to 7 stages.",
    user: `GOAL: ${goal}\nDETECTED TRACK: ${track ?? "unknown"}\nSTUDENT: ${profile ? profileForPrompt(profile) : "no profile"}\nSKILL CATALOG: ${compact(skills.map((s) => ({ id: s.id, name: s.name, prereq: s.prerequisites, hours: s.estimatedHours })))}`,
  });
}

// ───────────────────────── CareerGuidanceService ─────────────────────────
export const careerGuidanceSchema = z.object({
  summary: z.string(),
  paths: z.array(
    z.object({
      careerPathId: z.string(),
      alignment: z.enum(["strong", "moderate", "exploratory"]),
      why: z.string(),
      gaps: z.array(z.string()),
      firstThreeSteps: z.array(z.string()),
    }),
  ),
  higherEducationAdvice: z.string(),
  caveats: z.array(z.string()),
});

export async function careerGuidance(uid: string, question: string, profile: StudentProfile, paths: (CareerPath & { coverage: number })[]) {
  return structured({
    uid,
    feature: "career-guidance",
    name: "career_guidance",
    schema: careerGuidanceSchema,
    system:
      "You are a career counsellor. Use only careerPathIds from context. 'coverage' is the share of required skills the student already completed (computed). Alignment is about interests and goals, not a prediction of success. Never mention salary numbers.",
    user: `QUESTION: ${question || "Which paths fit me best?"}\nSTUDENT: ${profileForPrompt(profile)}\nCAREER PATHS: ${compact(paths.map((p) => ({ id: p.id, title: p.title, kind: p.kind, requiredSkills: p.requiredSkills, coverage: p.coverage, furtherEducation: p.furtherEducation })))}`,
  });
}

// ───────────────────────── InterviewPreparationService ─────────────────────────
export const interviewQuestionsSchema = z.object({
  role: z.string(),
  company: z.string().nullable(),
  note: z.string(),
  questions: z.array(
    z.object({
      id: z.string(),
      type: z.enum(["technical", "coding", "hr", "aptitude"]),
      difficulty: z.enum(["easy", "medium", "hard"]),
      question: z.string(),
      whatGoodLooksLike: z.string(),
    }),
  ),
});

export async function interviewQuestions(uid: string, input: { role: string; company?: string | null; types: string[]; count: number }, profile: StudentProfile | null) {
  return structured({
    uid,
    feature: "interview-questions",
    name: "interview_questions",
    schema: interviewQuestionsSchema,
    system:
      "Generate realistic practice interview questions for Indian campus and off-campus hiring. If a company is named, say in `note` that these are practice questions in the style commonly reported for that kind of role and that the company's actual process may differ. Never claim questions are leaked or official.",
    user: `ROLE: ${input.role}\nCOMPANY: ${input.company ?? "none"}\nTYPES: ${input.types.join(", ")}\nCOUNT: ${input.count}\nSTUDENT: ${profile ? profileForPrompt(profile) : "unknown"}`,
  });
}

export const answerFeedbackSchema = z.object({
  overall: z.enum(["strong", "good", "needs-work"]),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  improvedAnswer: z.string(),
  communicationTips: z.array(z.string()),
});

export async function answerFeedback(uid: string, question: string, answer: string, role: string) {
  return structured({
    uid,
    feature: "interview-feedback",
    name: "answer_feedback",
    schema: answerFeedbackSchema,
    system: "You are a supportive but honest interviewer. Give specific, actionable feedback on content, structure and English communication.",
    user: `ROLE: ${role}\nQUESTION: ${question}\nCANDIDATE ANSWER: ${answer}`,
  });
}

// ───────────────────────── Project builder ─────────────────────────
export const projectPlanSchema = z.object({
  title: z.string(),
  pitch: z.string(),
  skillsDeveloped: z.array(z.string()),
  stack: z.array(z.object({ layer: z.string(), choice: z.string(), why: z.string() })),
  features: z.array(z.object({ name: z.string(), priority: z.enum(["must", "should", "could"]) })),
  dataModel: z.array(z.object({ entity: z.string(), fields: z.array(z.string()) })),
  apiEndpoints: z.array(z.object({ method: z.string(), path: z.string(), purpose: z.string() })),
  milestones: z.array(z.object({ title: z.string(), tasks: z.array(z.string()), estimatedHours: z.number() })),
  githubTips: z.array(z.string()),
});

export async function projectPlan(uid: string, input: { idea: string; level: string }, profile: StudentProfile | null, template?: ProjectTemplate) {
  return structured({
    uid,
    feature: "project-builder",
    name: "project_plan",
    schema: projectPlanSchema,
    maxTokens: 3500,
    system: "You are a senior engineer mentoring a student. Produce a buildable, appropriately scoped project plan for their level and weekly hours.",
    user: `IDEA: ${input.idea}\nLEVEL: ${input.level}\nTEMPLATE: ${template ? compact(template) : "none"}\nSTUDENT: ${profile ? profileForPrompt(profile) : "unknown"}`,
  });
}

// ───────────────────────── Extraction (Scrapingdog → structured facts) ─────────────────────────
export const extractionSchema = z.object({
  pageAbout: z.string(),
  isOfficialCollegeSite: z.boolean(),
  facts: z.array(
    z.object({
      field: z.enum([
        "course.totalFee",
        "course.annualFee",
        "course.minClass12Percent",
        "course.eligibility",
        "course.seats",
        "course.admissionMode",
        "hostelAnnual",
        "placements.medianLPA",
        "placements.averageLPA",
        "placements.highestLPA",
        "placements.placementPercent",
        "accreditation",
        "establishedYear",
      ]),
      programme: z.enum(PROGRAMME_NAMES).nullable(),
      numericValue: z.number().nullable(),
      textValue: z.string().nullable(),
      evidenceQuote: z.string(),
      reportingPeriod: z.string().nullable(),
      scopeNote: z.string().nullable(),
    }),
  ),
  usefulLinks: z.array(z.object({ url: z.string(), why: z.string() })),
});

const FACT_LINE = /₹|rs\.?\s?\d|inr|lakh|lac|fee|tuition|semester|per annum|placement|package|lpa|ctc|salary|recruit|eligib|class\s?(xii|12)|10\+2|%|naac|nirf|accredit|grade|establish|founded|since\s(19|20)\d\d|seats|intake|admission|entrance|hostel|bca|b\.?\s?tech|b\.?\s?e\b|bba|b\.?\s?com|b\.?\s?sc|mca|mba|computer/i;

/**
 * Keeps the lines most likely to carry facts (plus one line of context each) so the page fits a
 * short prompt. Used for the Scrapingdog AI provider, whose prompt is a single GET parameter.
 */
export function factExcerpt(text: string, maxChars: number) {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const keep = new Set<number>();
  lines.forEach((l, i) => {
    if (FACT_LINE.test(l)) [i - 1, i, i + 1].forEach((j) => j >= 0 && j < lines.length && keep.add(j));
  });
  const picked = [...keep].sort((a, b) => a - b).map((i) => lines[i].slice(0, 300));
  const out: string[] = [];
  let size = 0;
  for (const l of picked) {
    if (size + l.length + 1 > maxChars) break;
    out.push(l);
    size += l.length + 1;
  }
  return out.join("\n") || text.slice(0, maxChars);
}

export async function extractCollegeFacts(uid: string, collegeName: string, pageUrl: string, pageText: string, links: { url: string; label: string }[]) {
  const short = env.aiProvider === "scrapingdog";
  const pageBody = short ? factExcerpt(pageText, Math.max(1200, env.SCRAPINGDOG_AI_MAX_PROMPT_CHARS - 3800)) : pageText.slice(0, 40_000);
  const linkList = short ? links.slice(0, 8) : links;
  return structured({
    uid,
    feature: "extraction",
    name: "college_fact_extraction",
    schema: extractionSchema,
    maxTokens: 2500,
    system:
      `You extract facts from a scraped page of an Indian college or university website. Only output a fact when the page text explicitly states it; evidenceQuote must be a short verbatim snippet (max 25 words) from the page that contains the value. For course.* fields set programme to the matching programme (${PROGRAMME_NAMES.join(", ")}); skip programmes not in that list. Map B.Tech/B.E. in computer science or IT to "BTech CSE". Fees in INR as plain numbers (e.g. 1.5 lakh = 150000). Packages in LPA. If a fee is per semester, convert to annualFee by ×2 and say so in scopeNote. If placement figures are institution-wide, say so in scopeNote. Return an empty facts array if nothing relevant is present. usefulLinks: pick up to 5 links from LINKS that likely contain fees, admissions or placement data.`,
    user: `COLLEGE: ${collegeName}\nPAGE URL: ${pageUrl}\nLINKS: ${compact(linkList)}\nPAGE TEXT${short ? " (fact-bearing lines)" : ""}:\n${pageBody}`,
  });
}

// ───────────────────────── Personal assistant (RAG) ─────────────────────────
export const assistantSchema = z.object({
  answer: z.string(),
  citedSourceIds: z.array(z.string()),
  suggestedActions: z.array(z.object({ label: z.string(), route: z.string() })),
  missingInformation: z.array(z.string()),
});

export async function assistantAnswer(
  uid: string,
  question: string,
  profile: StudentProfile | null,
  retrieved: { id: string; type: string; title: string; content: string; url?: string }[],
  history: { role: "user" | "assistant"; content: string }[],
) {
  return structured({
    uid,
    feature: "assistant",
    name: "assistant_answer",
    schema: assistantSchema,
    system: `You are the CollegeCompass personal student assistant. Answer conversationally (markdown allowed, short paragraphs and lists). Ground factual claims in RETRIEVED records and cite their ids in citedSourceIds. If something is not in RETRIEVED, say it is not in CollegeCompass data yet. suggestedActions routes must be one of: /app/colleges, /app/compare, /app/journey, /app/roadmap, /app/courses, /app/projects, /app/opportunities, /app/interview, /app/career, /app/finance, /app/admission.`,
    user: `STUDENT PROFILE: ${profile ? profileForPrompt(profile) : "not set"}\nRECENT CONVERSATION: ${compact(history.slice(-6))}\nRETRIEVED: ${compact(retrieved)}\nQUESTION: ${question}`,
  });
}

export type { LearningResource };

// ───────────────────────── Course finder narrative ─────────────────────────
export const courseFinderSchema = z.object({
  summary: z.string(),
  perCourse: z.array(z.object({ degreeId: z.string(), whyItFits: z.string(), watchOut: z.string() })),
  questionsToAskYourself: z.array(z.string()),
  nextStep: z.string(),
});

export async function courseFinderNarrative(uid: string, answers: unknown, ranked: unknown) {
  return structured({
    uid,
    feature: "course-finder",
    name: "course_finder",
    schema: courseFinderSchema,
    system:
      "You help a Class 12 student in India choose an undergraduate degree. Scores were computed by a transparent formula; do not change or restate them as certainties. Use only the programmes and facts in CONTEXT. Be honest about trade-offs and eligibility checks. Never promise jobs or salaries. Write for a 17-year-old: plain, warm, concrete. Cover the top 3 programmes in perCourse.",
    user: `STUDENT ANSWERS: ${compact(answers)}\nCONTEXT (ranked programmes with criteria): ${compact(ranked)}`,
  });
}
