export type SourceCategory = "official" | "aggregator" | "user" | "derived";
export interface Fact<T> {
  value: T;
  sourceUrl: string;
  sourceName: string;
  sourceCategory: SourceCategory;
  reportingPeriod?: string;
  extractedAt: string;
  method: string;
  status: "unverified" | "verified" | "rejected";
  note?: string;
}
export interface ResolvedFact<T> {
  value: T | null;
  primary: Fact<T> | null;
  alternatives: Fact<T>[];
  conflict: boolean;
  basis: string;
  derived?: boolean;
  spread?: { min: number; max: number };
}

export interface CollegeSummary {
  id: string;
  slug: string;
  name: string;
  shortName?: string;
  city: string;
  state: string;
  ownership: "private" | "government";
  institutionType: string;
  womenOnly: boolean;
  website?: string;
  course: { name: string; durationYears: number; specializations: string[] } | null;
  programmeFee: number | null;
  programmeFeeDerived: boolean;
  programmeFeeSpread?: { min: number; max: number };
  hostelAnnual: number | null;
  medianLPA: number | null;
  averageLPA: number | null;
  highestLPA: number | null;
  placementScope: string | null;
  accreditation: string | null;
  minClass12Percent: number | null;
  conflicts: string[];
  dataStatus: string;
  lastVerifiedAt: string | null;
  updatedAt: string;
}

export interface CollegeCourse {
  name: string;
  level: string;
  durationYears: number;
  specializations?: string[];
  seats?: Fact<number>[];
  eligibility?: Fact<string>[];
  minClass12Percent?: Fact<number>[];
  totalFee?: Fact<number>[];
  annualFee?: Fact<number>[];
  admissionMode?: Fact<string>[];
  entranceExams?: string[];
}

export interface College {
  id: string;
  slug: string;
  name: string;
  shortName?: string;
  city: string;
  state: string;
  ownership: string;
  institutionType: string;
  affiliation?: string;
  womenOnly?: boolean;
  website?: string;
  courses: CollegeCourse[];
  recruiters?: Fact<string[]>[];
  placements?: { scope: string };
  summary?: string;
  dataStatus: string;
  lastVerifiedAt?: string | null;
  enrichment?: { at: string; status: string; added?: number };
  updatedAt: string;
}

export interface Course {
  id: string;
  title: string;
  platform: string;
  provider: string;
  url: string;
  description: string;
  skills: string[];
  level: "beginner" | "intermediate" | "advanced";
  durationHours?: number | null;
  language: string;
  pricing: "free" | "free-audit" | "paid" | "subscription";
  priceInr?: number | null;
  priceNote: string;
  certificate: "free" | "paid" | "none" | "varies";
  verification: { status: string; lastVerifiedAt: string | null };
}

export interface Skill {
  id: string;
  name: string;
  category: string;
  tracks: string[];
  prerequisites: string[];
  recommendedYear: number;
  estimatedHours: number;
  description: string;
}

export interface Profile {
  uid: string;
  name: string;
  email?: string;
  location?: { city?: string; state?: string };
  preferredLanguage?: string;
  status: "pre-admission" | "in-college" | "graduate";
  academic: {
    currentQualification?: string;
    class10Percent?: number | null;
    class12Percent?: number | null;
    degree?: string;
    university?: string;
    college?: string;
    specialization?: string;
    degreeDurationYears?: number;
    currentYear?: number | null;
    currentSemester?: number | null;
    cgpa?: number | null;
    targetCourse?: string;
  };
  preferences: { learningStyle?: string; interests?: string[]; preferredDomains?: string[] };
  financial: {
    monthlyLearningBudget?: number | null;
    preferFree?: boolean;
    willingToPayForCertificates?: boolean;
    totalEducationBudget?: number | null;
    needsScholarship?: boolean;
    needsHostel?: boolean;
  };
  career: {
    targetRoles?: string[];
    targetTrack?: string;
    preferredLocations?: string[];
    workMode?: "remote" | "office" | "hybrid" | "any";
    higherEducationInterest?: boolean;
    entrepreneurialInterest?: boolean;
  };
  availability: { hoursPerWeek: number };
  skills: { id: string; status: "learning" | "completed" }[];
  dsaProgress?: Record<string, "not-started" | "in-progress" | "done">;
  onboardingComplete: boolean;
}

export interface PlannedSkill {
  id: string;
  name: string;
  estimatedHours: number;
  status: "completed" | "learning" | "ready" | "locked";
  missingPrerequisites: string[];
  courses: { free: Course[]; paid: Course[] };
}

export interface Journey {
  stage: string;
  track: string;
  trackLabel: string;
  yearFocus: string[];
  nextSkills: PlannedSkill[];
  skills: PlannedSkill[];
  phases: { label: string; semester: number; hours: number; beyondDegree: boolean; skills: { id: string; name: string; hours: number }[] }[];
  progress: { trackSkillsCompleted: number; trackSkillsTotal: number; explanation: string };
  timeline: { hoursPerWeek: number; totalHours: number; weeks: number; explanation: string };
}

export interface Opportunity {
  id: string;
  kind: "internship" | "job";
  title: string;
  company: string;
  location: string;
  via?: string;
  description?: string;
  extensions: string[];
  applyLinks: { title: string; link: string }[];
  skillsDetected: string[];
  query: string;
  source: { name: string; api: string; fetchedAt: string };
  match?: { matchedSkills: string[]; learningSkills: string[]; missingSkills: string[]; location: string; experienceNote: string | null; note: string };
}

export interface Health {
  ok: boolean;
  services: { database: string; firebaseAuth: boolean; demoAuth: boolean; ai: boolean; aiProvider: "gemini" | "scrapingdog" | "openai" | null; aiLabel: string | null; scrapingdog: boolean };
  credits: { used: number; calls: number; cap: number; remainingUnderCap: number; lastCallAt: string | null; configured: boolean };
}
