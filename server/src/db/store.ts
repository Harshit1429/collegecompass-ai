/**
 * Storage abstraction. Production uses Cloud Firestore (firebase-admin).
 * Local development without Firebase credentials falls back to a JSON file store
 * so the app can be run and tested end-to-end. The API is intentionally small:
 * Firestore equality filters only, ordering/limits done in memory for MVP-sized data.
 */
export type Where = [field: string, op: "==" | "array-contains", value: unknown];

export interface ListOptions {
  where?: Where[];
  orderBy?: { field: string; direction?: "asc" | "desc" };
  limit?: number;
}

export interface DataStore {
  readonly kind: "firestore" | "local";
  get<T>(collection: string, id: string): Promise<(T & { id: string }) | null>;
  list<T>(collection: string, options?: ListOptions): Promise<(T & { id: string })[]>;
  set<T extends object>(collection: string, id: string, data: T, merge?: boolean): Promise<void>;
  add<T extends object>(collection: string, data: T): Promise<string>;
  update(collection: string, id: string, data: Record<string, unknown>): Promise<void>;
  delete(collection: string, id: string): Promise<void>;
}

export const Collections = {
  users: "users",
  profiles: "studentProfiles",
  colleges: "colleges",
  courses: "courses",
  degrees: "degreeProgrammes",
  skills: "skillCatalog",
  careerPaths: "careerPaths",
  projectTemplates: "projectTemplates",
  roadmaps: "learningRoadmaps",
  projects: "projects",
  opportunities: "opportunities",
  applications: "applicationTrackers",
  admissionTrackers: "admissionTrackers",
  saved: "savedItems",
  conversations: "chatConversations",
  scrapingJobs: "scrapingJobs",
  sourceEvidence: "sourceEvidence",
  extractionReviews: "extractionReviews",
  creditLedger: "creditLedger",
  aiUsage: "aiUsage",
  searchCache: "searchCache",
  campaigns: "scrapingCampaigns",
  reviews: "collegeReviews",
} as const;

export function applyListOptions<T extends Record<string, any>>(rows: T[], options?: ListOptions): T[] {
  let out = rows;
  if (options?.where) {
    for (const [field, op, value] of options.where) {
      out = out.filter((r) => {
        const v = getPath(r, field);
        return op === "==" ? v === value : Array.isArray(v) && v.includes(value);
      });
    }
  }
  if (options?.orderBy) {
    const { field, direction = "asc" } = options.orderBy;
    out = [...out].sort((a, b) => {
      const av = getPath(a, field);
      const bv = getPath(b, field);
      if (av === bv) return 0;
      if (av === undefined || av === null) return 1;
      if (bv === undefined || bv === null) return -1;
      return (av > bv ? 1 : -1) * (direction === "asc" ? 1 : -1);
    });
  }
  if (options?.limit) out = out.slice(0, options.limit);
  return out;
}

function getPath(obj: Record<string, any>, path: string) {
  return path.split(".").reduce<any>((acc, k) => (acc == null ? acc : acc[k]), obj);
}
