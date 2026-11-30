import type { CollegeSummary } from "./facts";

/**
 * Transparent, deterministic college match scoring. No AI involved: every number on screen
 * can be traced to a formula below. Criteria with missing data are excluded (not guessed)
 * and the response reports how many criteria the score is based on.
 */
export interface MatchInput {
  course: string;
  budgetTotal?: number | null; // INR for the whole programme
  includeHostel?: boolean;
  class12Percent?: number | null;
  preferredCity?: string | null;
  weights?: Partial<Record<CriterionKey, number>>;
}

export type CriterionKey = "budget" | "placements" | "accreditation" | "location";

export interface CriterionResult {
  key: CriterionKey | "eligibility";
  label: string;
  score: number | null; // 0..100, null = not enough data
  weight: number;
  explanation: string;
}

export interface MatchResult {
  collegeId: string;
  score: number | null;
  coverage: { used: number; total: number };
  eligibility: "eligible" | "below-published-minimum" | "unknown";
  criteria: CriterionResult[];
  estimatedTotalCost: number | null;
}

const DEFAULT_WEIGHTS: Record<CriterionKey, number> = { budget: 35, placements: 35, accreditation: 15, location: 15 };

const NAAC: Record<string, number> = { "A++": 100, "A+": 90, A: 80, "B++": 70, "B+": 60, B: 50, C: 35 };

export function naacScore(accreditation: string | null): number | null {
  if (!accreditation) return null;
  const m = accreditation.toUpperCase().match(/NAAC\s*(?:GRADE\s*)?(A\+\+|A\+|A|B\+\+|B\+|B|C)/);
  return m ? (NAAC[m[1]] ?? null) : null;
}

export function scoreCollege(c: CollegeSummary, input: MatchInput, placementCeilingLPA: number): MatchResult {
  const weights = { ...DEFAULT_WEIGHTS, ...(input.weights ?? {}) };
  const criteria: CriterionResult[] = [];
  const years = c.course?.durationYears ?? 3;
  const hostelCost = input.includeHostel && c.hostelAnnual ? c.hostelAnnual * years : 0;
  const totalCost = c.programmeFee !== null ? c.programmeFee + hostelCost : null;

  // Eligibility is a gate, not a weighted score.
  let eligibility: MatchResult["eligibility"] = "unknown";
  let eligibilityExplanation = "This college has not published a minimum Class 12 percentage in our sources. Check with the college.";
  if (c.minClass12Percent !== null && input.class12Percent != null) {
    eligibility = input.class12Percent >= c.minClass12Percent ? "eligible" : "below-published-minimum";
    eligibilityExplanation = `Published minimum is ${c.minClass12Percent}% in Class 12; you entered ${input.class12Percent}%.`;
  }
  criteria.push({
    key: "eligibility",
    label: "Eligibility",
    score: null,
    weight: 0,
    explanation: eligibilityExplanation,
  });

  // Budget: 100 when cost ≤ 70% of budget, linear to 60 at 100% of budget, then down to 0 at 150%.
  if (input.budgetTotal && totalCost !== null) {
    const r = totalCost / input.budgetTotal;
    const score = r <= 0.7 ? 100 : r <= 1 ? 100 - ((r - 0.7) / 0.3) * 40 : Math.max(0, 60 - ((r - 1) / 0.5) * 60);
    criteria.push({
      key: "budget",
      label: "Fits budget",
      score: Math.round(score),
      weight: weights.budget,
      explanation: `Estimated ${inr(totalCost)} (${c.programmeFeeDerived ? "annual fee × years" : "listed programme fee"}${hostelCost ? " + hostel" : ""}) is ${Math.round(r * 100)}% of your ${inr(input.budgetTotal)} budget.`,
    });
  } else {
    criteria.push({
      key: "budget",
      label: "Fits budget",
      score: null,
      weight: weights.budget,
      explanation: input.budgetTotal ? "No fee data in our sources yet." : "You did not set a budget.",
    });
  }

  // Placements: median package (falls back to average, which is noted) relative to the best in the result set.
  const pkg = c.medianLPA ?? c.averageLPA;
  if (pkg !== null && placementCeilingLPA > 0) {
    criteria.push({
      key: "placements",
      label: "Placement outcomes",
      score: Math.round(Math.min(100, (pkg / placementCeilingLPA) * 100)),
      weight: weights.placements,
      explanation: `${c.medianLPA !== null ? "Median" : "Average (no median published)"} package ₹${pkg} LPA${c.placementScope ? ` — scope: ${c.placementScope}` : ""}, compared with the highest figure among these results (₹${placementCeilingLPA} LPA).`,
    });
  } else {
    criteria.push({
      key: "placements",
      label: "Placement outcomes",
      score: null,
      weight: weights.placements,
      explanation: "No placement figures in our sources yet. Not scored rather than guessed.",
    });
  }

  const acc = naacScore(c.accreditation);
  criteria.push({
    key: "accreditation",
    label: "Accreditation",
    score: acc,
    weight: weights.accreditation,
    explanation: acc !== null ? `${c.accreditation} mapped to ${acc}/100 (A++ = 100 … C = 35).` : "No NAAC grade in our sources.",
  });

  if (input.preferredCity) {
    const same = c.city.toLowerCase() === input.preferredCity.toLowerCase();
    criteria.push({
      key: "location",
      label: "Location",
      score: same ? 100 : 40,
      weight: weights.location,
      explanation: same ? `In your preferred city (${c.city}).` : `In ${c.city}, not your preferred city.`,
    });
  } else {
    criteria.push({ key: "location", label: "Location", score: null, weight: weights.location, explanation: "No preferred city set." });
  }

  const scored = criteria.filter((x) => x.key !== "eligibility" && x.score !== null && x.weight > 0);
  const weightSum = scored.reduce((s, x) => s + x.weight, 0);
  const score = weightSum ? Math.round(scored.reduce((s, x) => s + (x.score as number) * x.weight, 0) / weightSum) : null;

  return {
    collegeId: c.id,
    score,
    coverage: { used: scored.length, total: criteria.filter((x) => x.key !== "eligibility" && x.weight > 0).length },
    eligibility,
    criteria,
    estimatedTotalCost: totalCost,
  };
}

export const inr = (n: number) =>
  n >= 100000 ? `₹${(n / 100000).toFixed(2).replace(/\.00$/, "")} lakh` : `₹${n.toLocaleString("en-IN")}`;
