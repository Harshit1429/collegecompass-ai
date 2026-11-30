import { z } from "zod";
import { STREAM_LABEL, type DegreeProgramme, type Stream } from "../seed/degrees";

/**
 * Deterministic degree-course fit scoring. Every point is explained.
 * The student answers a short quiz; we build a "you" profile on the same six dimensions
 * the programmes are rated on, then combine interest match, maths fit, goal fit and constraints.
 */

export const DIMENSIONS = ["math", "coding", "theory", "industry", "business", "research"] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const DIMENSION_LABEL: Record<Dimension, string> = {
  math: "Mathematics",
  coding: "Programming",
  theory: "Theory",
  industry: "Hands-on / industry",
  business: "Business & management",
  research: "Research",
};

export const finderInputSchema = z.object({
  stream: z.enum(["pcm", "pcb", "commerce-maths", "commerce", "arts"]),
  mathComfort: z.number().int().min(1).max(5),
  interests: z.array(z.enum(["coding", "apps", "data", "business", "research", "people", "maths"])).max(7),
  goal: z.enum(["job-early", "engineering", "higher-studies", "business", "not-sure"]),
  prefersThreeYears: z.boolean().default(false),
  avoidCompetitiveEntrance: z.boolean().default(false),
  class12Percent: z.number().min(0).max(100).nullable().optional(),
  note: z.string().max(400).optional(),
});
export type FinderInput = z.infer<typeof finderInputSchema>;

const INTEREST_EFFECT: Record<FinderInput["interests"][number], Partial<Record<Dimension, number>>> = {
  coding: { coding: 2.5, industry: 0.5 },
  apps: { coding: 2, industry: 1.5 },
  data: { math: 1.5, coding: 1, research: 0.5 },
  business: { business: 2.5, industry: 0.5 },
  research: { theory: 2, research: 2.5 },
  people: { business: 1.5, industry: 1 },
  maths: { math: 2, theory: 1 },
};

export function studentProfile(input: FinderInput): Record<Dimension, number> {
  const p: Record<Dimension, number> = { math: input.mathComfort, coding: 1.5, theory: 2, industry: 2, business: 1.5, research: 1.5 };
  for (const i of input.interests) for (const [d, v] of Object.entries(INTEREST_EFFECT[i])) p[d as Dimension] += v as number;
  if (input.goal === "higher-studies") { p.theory += 1; p.research += 1; }
  if (input.goal === "job-early") p.industry += 1;
  if (input.goal === "business") p.business += 1;
  for (const d of DIMENSIONS) p[d] = Math.max(1, Math.min(5, Math.round(p[d] * 10) / 10));
  return p;
}

const GOAL_FIT: Record<FinderInput["goal"], (d: DegreeProgramme) => { score: number; why: string }> = {
  "job-early": (d) => ({
    score: Math.round((d.durationYears === 3 ? 60 : 30) + d.profile.industry * 8),
    why: `${d.durationYears}-year programme with ${d.profile.industry >= 4 ? "a strong" : "a moderate"} hands-on focus.`,
  }),
  engineering: (d) => ({
    score: d.id === "btech-cse" ? 100 : d.profile.coding >= 4 ? 65 : 20,
    why: d.id === "btech-cse" ? "The engineering degree itself." : d.profile.coding >= 4 ? "A computing degree; some engineering-only roles may still ask for BTech." : "Not a computing or engineering degree.",
  }),
  "higher-studies": (d) => ({
    score: Math.round((d.profile.theory + d.profile.research) * 10),
    why: `Theory ${d.profile.theory}/5 and research ${d.profile.research}/5 prepare you for postgraduate study (${d.higherStudies.slice(0, 2).join(", ")}).`,
  }),
  business: (d) => ({
    score: d.profile.business * 20,
    why: `Business & management focus ${d.profile.business}/5.`,
  }),
  "not-sure": () => ({ score: 60, why: "No goal selected, so this criterion is neutral." }),
};

export interface Criterion { key: string; label: string; score: number; weight: number; explanation: string }

export function scoreDegree(d: DegreeProgramme, input: FinderInput, you: Record<Dimension, number>) {
  const eligibility = d.eligibility[input.stream as Stream];
  const criteria: Criterion[] = [];

  // 1. Interest match: average distance between your profile and the programme on six dimensions.
  const gaps = DIMENSIONS.map((k) => ({ k, gap: Math.abs(you[k] - d.profile[k]) }));
  const avgGap = gaps.reduce((s, g) => s + g.gap, 0) / gaps.length;
  const biggest = [...gaps].sort((a, b) => b.gap - a.gap).slice(0, 2).filter((g) => g.gap >= 1.5);
  criteria.push({
    key: "interests",
    label: "Matches your interests",
    score: Math.round(Math.max(0, 100 - avgGap * 25)),
    weight: 45,
    explanation: biggest.length
      ? `Average gap ${avgGap.toFixed(1)} on a 1–5 scale. Biggest differences: ${biggest.map((g) => `${DIMENSION_LABEL[g.k].toLowerCase()} (you ${you[g.k]}, course ${d.profile[g.k]})`).join(", ")}.`
      : `Average gap ${avgGap.toFixed(1)} on a 1–5 scale. Close on every dimension.`,
  });

  // 2. Maths fit: penalise programmes that need much more maths than you're comfortable with.
  const mathGap = d.profile.math - input.mathComfort;
  criteria.push({
    key: "maths",
    label: "Maths load",
    score: mathGap <= 0 ? 100 : mathGap === 1 ? 70 : mathGap === 2 ? 35 : 10,
    weight: 20,
    explanation: mathGap <= 0 ? `Needs maths at about ${d.profile.math}/5; you rated yourself ${input.mathComfort}/5.` : `Needs maths at about ${d.profile.math}/5, above your ${input.mathComfort}/5. Expect extra effort.`,
  });

  // 3. Goal fit.
  const g = GOAL_FIT[input.goal](d);
  criteria.push({ key: "goal", label: "Fits your goal", score: Math.min(100, g.score), weight: 25, explanation: g.why });

  // 4. Practical constraints.
  let c = 100;
  const notes: string[] = [];
  if (input.prefersThreeYears && d.durationYears > 3) { c -= 50; notes.push(`${d.durationYears} years, longer than you prefer`); }
  if (input.avoidCompetitiveEntrance && d.entranceCompetitiveness >= 4) { c -= 50; notes.push("admission usually needs a competitive entrance exam"); }
  criteria.push({ key: "constraints", label: "Duration and entrance", score: Math.max(0, c), weight: 10, explanation: notes.length ? `${notes.join("; ")}.` : "No conflicts with your duration or entrance preferences." });

  const weightSum = criteria.reduce((s, x) => s + x.weight, 0);
  let score = Math.round(criteria.reduce((s, x) => s + x.score * x.weight, 0) / weightSum);
  if (eligibility === "no") score = Math.min(score, 15);

  return {
    degreeId: d.id,
    score,
    eligibility,
    eligibilityExplanation:
      eligibility === "yes"
        ? `Your stream (${STREAM_LABEL[input.stream]}) is normally accepted.`
        : eligibility === "check"
          ? `Some colleges accept ${STREAM_LABEL[input.stream]}, others don't. Check each college's rules.`
          : `Usually not open to ${STREAM_LABEL[input.stream]}. ${d.eligibilityNote}`,
    criteria,
  };
}

export const FINDER_METHOD =
  "Fit = 45% interest match + 20% maths load + 25% goal fit + 10% duration and entrance preferences. Interest match compares your answers with CollegeCompass editorial ratings of each programme on six dimensions (1–5). If your Class 12 stream is usually not accepted, the score is capped at 15. This is guidance to narrow your options, not a prediction of success.";
