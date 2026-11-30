import { Router } from "express";
import { z } from "zod";
import { env } from "../config/env";
import { asyncHandler, parseBody } from "../lib/http";
import { optionalAuth } from "../middleware/auth";
import { catalog } from "../services/catalog";
import { summarizeCollege } from "../services/facts";
import { scoreCollege } from "../services/scoring";
import { collegeRecommendationNarrative } from "../services/ai/services";

export const recommendRouter = Router();

const schema = z.object({
  course: z.string().default("BCA"),
  budgetTotal: z.number().positive().nullable().optional(),
  includeHostel: z.boolean().default(false),
  class12Percent: z.number().min(0).max(100).nullable().optional(),
  preferredCity: z.string().nullable().optional(),
  state: z.string().nullable().optional(),
  weights: z
    .object({ budget: z.number().min(0).max(100), placements: z.number().min(0).max(100), accreditation: z.number().min(0).max(100), location: z.number().min(0).max(100) })
    .partial()
    .optional(),
  request: z.string().max(600).optional(),
  withAI: z.boolean().default(true),
});

recommendRouter.post(
  "/recommendations/colleges",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const input = parseBody(schema, req.body);
    const colleges = await catalog.colleges();
    const summaries = colleges
      .filter((c) => !c.excluded)
      .filter((c) => !input.state || c.state.toLowerCase() === input.state.toLowerCase())
      .map((c) => summarizeCollege(c, input.course))
      .filter((s) => s.course);
    const ceiling = Math.max(0, ...summaries.map((s) => s.medianLPA ?? s.averageLPA ?? 0));
    const ranked = summaries.slice()
      .map((summary) => ({ summary, match: scoreCollege(summary, input, ceiling) }))
      .sort((a, b) => {
        // Eligible and scored results first, then by score; incomplete data sinks rather than disappears.
        const pen = (x: typeof a) => (x.match.eligibility === "below-published-minimum" ? 1 : 0);
        if (pen(a) !== pen(b)) return pen(a) - pen(b);
        return (b.match.score ?? -1) - (a.match.score ?? -1);
      })
      .slice(0, 25);

    let narrative = null;
    let aiStatus: "used" | "not-configured" | "sign-in-required" | "skipped" | "failed" = "skipped";
    if (input.withAI) {
      if (!env.aiConfigured) aiStatus = "not-configured";
      else if (!req.user) aiStatus = "sign-in-required";
      else {
        try {
          narrative = await collegeRecommendationNarrative(
            req.user.uid,
            input.request ?? `Course ${input.course}, budget ${input.budgetTotal ?? "not set"}, Class 12 ${input.class12Percent ?? "not set"}%, city ${input.preferredCity ?? "any"}.`,
            ranked.slice(0, 5),
          );
          aiStatus = "used";
        } catch (e) {
          console.error("[recommend] AI narrative failed:", (e as Error).message);
          aiStatus = "failed";
        }
      }
    }

    res.json({
      method: {
        description:
          "Scores are a weighted average of the criteria below that have data. Criteria without data are excluded, not guessed. Eligibility is checked separately against the published minimum Class 12 percentage.",
        weights: { budget: 35, placements: 35, accreditation: 15, location: 15, ...(input.weights ?? {}) },
      },
      results: ranked,
      narrative,
      aiStatus,
      disclaimer: "Recommendations do not guarantee admission or placement. Confirm fees and eligibility on each college's official website before applying.",
    });
  }),
);
