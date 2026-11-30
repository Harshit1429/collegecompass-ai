/** Core domain types shared across services. */

export type SourceCategory = "official" | "aggregator" | "user" | "derived";
export type FactStatus = "unverified" | "verified" | "rejected";
export type CollectionMethod = "manual-research" | "scrapingdog" | "admin" | "web-research";

/** A single sourced value. Every factual field is a list of these so conflicts stay visible. */
export interface Fact<T> {
  value: T;
  sourceUrl: string;
  sourceName: string;
  sourceCategory: SourceCategory;
  reportingPeriod?: string;
  extractedAt: string;
  method: CollectionMethod;
  status: FactStatus;
  note?: string;
}
export type FactList<T> = Fact<T>[];

export interface CollegeCourse {
  name: string; // e.g. "BCA"
  level: "UG" | "PG";
  durationYears: number;
  specializations?: string[];
  seats?: FactList<number>;
  eligibility?: FactList<string>;
  minClass12Percent?: FactList<number>;
  totalFee?: FactList<number>; // INR, whole programme, tuition and listed academic fees
  annualFee?: FactList<number>; // INR per year
  admissionMode?: FactList<string>;
  entranceExams?: string[];
}

export interface Placements {
  scope: string; // what the figures cover, e.g. "UG (3-year programmes)", "University-wide"
  averageLPA?: FactList<number>;
  medianLPA?: FactList<number>;
  highestLPA?: FactList<number>;
  placementPercent?: FactList<number>;
}

export interface College {
  id: string;
  slug: string;
  name: string;
  shortName?: string;
  city: string;
  state: string;
  ownership: "private" | "government";
  institutionType: "university" | "affiliated-college" | "deemed-university";
  affiliation?: string;
  womenOnly?: boolean;
  website?: string;
  establishedYear?: FactList<number>;
  accreditation?: FactList<string>;
  courses: CollegeCourse[];
  hostelAnnual?: FactList<number>;
  placements?: Placements;
  recruiters?: FactList<string[]>;
  facilities?: string[];
  summary?: string;
  dataStatus: "seeded-research" | "scraped" | "verified";
  /** Discovered colleges stay hidden from students until at least one sourced fact is applied. */
  visibility?: "public" | "hidden";
  websiteHost?: string;
  discovery?: { campaignId?: string; query: string; title: string; snippet?: string; foundAt: string };
  scrapedAt?: string | null;
  /** Set when web research shows the record is not a college (school, coaching centre, news page). */
  excluded?: boolean;
  enrichment?: { at: string; status: "enriched" | "no-new-data" | "no-data" | "failed" | "not-a-college"; added?: number; note?: string; searches?: string[]; sources?: string[] };
  lastVerifiedAt?: string | null;
  onlineReviews?: {
    summary: string | null;
    themes: { topic: string; sentiment: string; detail: string }[];
    ratings: { site: string; rating: number; outOf: number; reviewCount: number | null; url: string | null }[];
    sources: { url: string; title: string }[];
    fetchedAt: string;
  };
  updatedAt: string;
}

export interface LearningResource {
  id: string;
  title: string;
  platform: string;
  provider: string; // instructor or institution
  url: string;
  description: string;
  skills: string[]; // skill catalog ids
  level: "beginner" | "intermediate" | "advanced";
  durationHours?: number | null;
  language: string;
  pricing: "free" | "free-audit" | "paid" | "subscription";
  priceInr?: number | null; // only when sourced; never guessed
  priceNote: string;
  certificate: "free" | "paid" | "none" | "varies";
  prerequisites?: string[];
  verification: { status: "curated" | "verified"; lastVerifiedAt: string | null; note?: string };
}

export interface Skill {
  id: string;
  name: string;
  category: "foundation" | "core-cs" | "web" | "mobile" | "data" | "cloud" | "security" | "career" | "soft";
  tracks: string[]; // career track ids
  prerequisites: string[];
  recommendedYear: number; // 1..4 typical
  estimatedHours: number; // rough guided-practice hours, used for timeline maths
  description: string;
}

export interface CareerPath {
  id: string;
  title: string;
  kind: "job" | "higher-education";
  track?: string;
  summary: string;
  requiredSkills: string[];
  entryRoles: string[];
  responsibilities: string[];
  certifications: { name: string; provider: string; url: string }[];
  furtherEducation: string[];
  portfolioProjects: string[];
  salaryNote: string;
}

export type JourneyStage = "discover" | "enroll" | "develop" | "prepare" | "graduate" | "evolve";

export interface StudentProfile {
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
    degree?: string; // e.g. BCA
    university?: string;
    college?: string;
    specialization?: string;
    degreeDurationYears?: number;
    currentYear?: number | null;
    currentSemester?: number | null;
    cgpa?: number | null;
    targetCourse?: string; // for pre-admission students
  };
  preferences: {
    learningStyle?: string;
    interests?: string[];
    preferredDomains?: string[];
  };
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
  skills: { id: string; status: "learning" | "completed"; updatedAt: string }[];
  dsaProgress?: Record<string, "not-started" | "in-progress" | "done">;
  priorities?: { placements: number; fees: number; accreditation: number; location: number };
  onboardingComplete: boolean;
  createdAt: string;
  updatedAt: string;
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
  source: { name: string; api: "scrapingdog-google-jobs" | "gemini-search"; fetchedAt: string; url?: string };
  postedNote?: string;
  payNote?: string;
}
