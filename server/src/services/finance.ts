import { z } from "zod";

/** Pure calculation service. Deliberately no AI: these are arithmetic, not language tasks. */

export const lineItemSchema = z.object({
  label: z.string().min(1).max(80),
  amount: z.number().min(0),
  frequency: z.enum(["one-time", "per-semester", "per-year", "per-month"]),
  basis: z.enum(["official", "estimate", "user-entered"]),
  sourceUrl: z.string().url().optional().nullable(),
});

export const financePlanSchema = z.object({
  durationYears: z.number().int().min(1).max(6),
  currentYear: z.number().int().min(1).max(6).default(1),
  items: z.array(lineItemSchema).max(40),
  scholarshipPerYear: z.number().min(0).default(0),
  annualMedianPackageLPA: z.number().min(0).optional().nullable(),
});

export type FinancePlan = z.infer<typeof financePlanSchema>;

const perYear = (amount: number, f: z.infer<typeof lineItemSchema>["frequency"]) =>
  f === "per-semester" ? amount * 2 : f === "per-month" ? amount * 12 : f === "per-year" ? amount : 0;

export function calculatePlan(plan: FinancePlan) {
  const years = plan.durationYears;
  const oneTime = plan.items.filter((i) => i.frequency === "one-time").reduce((s, i) => s + i.amount, 0);
  const recurringPerYear = plan.items.reduce((s, i) => s + perYear(i.amount, i.frequency), 0);

  const yearly = Array.from({ length: years }, (_, idx) => {
    const year = idx + 1;
    const gross = recurringPerYear + (year === 1 ? oneTime : 0);
    const scholarship = Math.min(plan.scholarshipPerYear, gross);
    return {
      year,
      gross,
      scholarship,
      net: gross - scholarship,
      semesters: [Math.round((gross - scholarship) / 2), Math.round((gross - scholarship) / 2)],
    };
  });

  const total = yearly.reduce((s, y) => s + y.gross, 0);
  const totalScholarship = yearly.reduce((s, y) => s + y.scholarship, 0);
  const net = total - totalScholarship;
  const remaining = yearly.filter((y) => y.year >= plan.currentYear).reduce((s, y) => s + y.net, 0);

  const byBasis = (["official", "estimate", "user-entered"] as const).map((basis) => ({
    basis,
    total: plan.items
      .filter((i) => i.basis === basis)
      .reduce((s, i) => s + (i.frequency === "one-time" ? i.amount : perYear(i.amount, i.frequency) * years), 0),
  }));

  const byItem = plan.items.map((i) => ({
    label: i.label,
    basis: i.basis,
    total: i.frequency === "one-time" ? i.amount : perYear(i.amount, i.frequency) * years,
  }));

  const median = plan.annualMedianPackageLPA ? plan.annualMedianPackageLPA * 100000 : null;
  const roi = median
    ? {
        costToMedianSalaryRatio: +(net / median).toFixed(2),
        note: "Ratio of your net programme cost to one year of the college's reported median package. This is not a salary prediction.",
      }
    : null;

  return { total, totalScholarship, net, remaining, annualAverage: Math.round(net / years), yearly, byBasis, byItem, roi };
}
