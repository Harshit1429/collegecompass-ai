import type { College, CollegeCourse, Fact, FactList } from "../types/domain";

const categoryRank = { official: 3, aggregator: 2, derived: 1, user: 0 } as const;

export interface ResolvedFact<T> {
  value: T | null;
  primary: Fact<T> | null;
  alternatives: Fact<T>[];
  conflict: boolean;
  /** "official", "aggregator", "derived" or "unavailable" — shown as a badge in the UI. */
  basis: string;
  spread?: { min: number; max: number };
}

/**
 * Picks the value to display: verified official > official > verified aggregator > most recent aggregator.
 * Numeric values from different sources that differ by more than `tolerance` are flagged as a conflict
 * instead of silently averaged.
 */
export function resolveFact<T>(facts: FactList<T> | undefined, tolerance = 0.1): ResolvedFact<T> {
  const usable = (facts ?? []).filter((f) => f.status !== "rejected");
  if (!usable.length) return { value: null, primary: null, alternatives: [], conflict: false, basis: "unavailable" };
  const sorted = [...usable].sort((a, b) => {
    const s = (f: Fact<T>) => categoryRank[f.sourceCategory] * 10 + (f.status === "verified" ? 5 : 0);
    if (s(b) !== s(a)) return s(b) - s(a);
    return b.extractedAt.localeCompare(a.extractedAt);
  });
  const primary = sorted[0];
  const alternatives = sorted.slice(1);
  let conflict = false;
  let spread: ResolvedFact<T>["spread"];
  const nums = usable.map((f) => f.value).filter((v): v is T & number => typeof v === "number");
  if (nums.length > 1) {
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    spread = { min, max };
    conflict = min > 0 && (max - min) / min > tolerance;
  } else if (usable.length > 1 && typeof primary.value === "string") {
    conflict = new Set(usable.map((f) => String(f.value).toLowerCase().trim())).size > 1;
  }
  return { value: primary.value, primary, alternatives, conflict, basis: primary.sourceCategory, spread };
}

export function findCourse(college: College, courseName?: string): CollegeCourse | undefined {
  if (!courseName) return college.courses.find((c) => c.totalFee?.length || c.annualFee?.length) ?? college.courses[0];
  const n = courseName.toLowerCase();
  return college.courses.find((c) => c.name.toLowerCase() === n);
}

/** Total programme fee: a sourced total when available, otherwise annual × duration (marked as derived). */
export function programmeFee(course: CollegeCourse | undefined): ResolvedFact<number> & { derived: boolean } {
  if (!course) return { ...resolveFact<number>(undefined), derived: false };
  const total = resolveFact(course.totalFee);
  if (total.value !== null) return { ...total, derived: false };
  const annual = resolveFact(course.annualFee);
  if (annual.value !== null && annual.primary) {
    const value = annual.value * course.durationYears;
    return {
      ...annual,
      value,
      basis: "derived",
      derived: true,
      spread: annual.spread
        ? { min: annual.spread.min * course.durationYears, max: annual.spread.max * course.durationYears }
        : undefined,
    };
  }
  return { ...total, derived: false };
}

/** Flattened, UI-friendly summary of a college for listing, comparison and scoring. */
export function summarizeCollege(college: College, courseName = "BCA") {
  const course = findCourse(college, courseName);
  const fee = programmeFee(course);
  const hostel = resolveFact(college.hostelAnnual);
  const median = resolveFact(college.placements?.medianLPA);
  const average = resolveFact(college.placements?.averageLPA);
  const highest = resolveFact(college.placements?.highestLPA);
  const accreditation = resolveFact(college.accreditation);
  const minPercent = resolveFact(course?.minClass12Percent);
  const conflicts = [
    fee.conflict && "programme fee",
    hostel.conflict && "hostel fee",
    median.conflict && "median package",
    average.conflict && "average package",
  ].filter(Boolean) as string[];
  return {
    id: college.id,
    slug: college.slug,
    name: college.name,
    shortName: college.shortName,
    city: college.city,
    state: college.state,
    ownership: college.ownership,
    institutionType: college.institutionType,
    womenOnly: !!college.womenOnly,
    website: college.website,
    course: course
      ? { name: course.name, durationYears: course.durationYears, specializations: course.specializations ?? [] }
      : null,
    programmeFee: fee.value,
    programmeFeeDerived: fee.derived,
    programmeFeeSpread: fee.spread,
    hostelAnnual: hostel.value,
    medianLPA: median.value,
    averageLPA: average.value,
    highestLPA: highest.value,
    placementScope: college.placements?.scope ?? null,
    accreditation: accreditation.value,
    minClass12Percent: minPercent.value,
    conflicts,
    dataStatus: college.dataStatus,
    lastVerifiedAt: college.lastVerifiedAt ?? null,
    updatedAt: college.updatedAt,
  };
}

export type CollegeSummary = ReturnType<typeof summarizeCollege>;
