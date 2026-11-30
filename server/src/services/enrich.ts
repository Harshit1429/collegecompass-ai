import { z } from "zod";
import { env } from "../config/env";
import { Collections, db } from "../db";
import { nowIso } from "../lib/http";
import { PROGRAMME_NAMES, normaliseProgramme } from "../seed/india";
import type { College, CollegeCourse, Fact } from "../types/domain";
import { webSearch } from "./ai/webSearch";
import { extractJson } from "./ai/scrapingdogAi";
import { patchCachedCollege } from "./catalog";

/**
 * Web research for colleges with missing facts: the AI searches the web and must give the
 * page each value came from. Values are stored as unverified facts with that source, marked
 * "web-researched", and never overwrite facts we already have from the college's site or our research.
 */

const sourced = <T extends z.ZodType>(v: T) =>
  z.object({ value: v, sourceUrl: z.string().nullish(), period: z.string().nullish() }).nullish().catch(null);
/** Numbers as models write them: "1,45,000", "₹1.45 lakh", "4.2 LPA". `rupees` converts lakh/crore to rupees. */
const numberFrom = (rupees: boolean) =>
  z.preprocess((v) => {
    if (typeof v === "number") return v;
    if (typeof v !== "string") return v;
    const t = v.toLowerCase().replace(/,/g, "");
    const m = t.match(/(\d+(?:\.\d+)?)/);
    if (!m) return Number.NaN;
    let n = parseFloat(m[1]);
    if (rupees && /lakh|lac|\bl\b/.test(t)) n *= 100_000;
    if (rupees && /crore|\bcr\b/.test(t)) n *= 10_000_000;
    return n;
  }, z.number().finite());
const num = numberFrom(false);
const inr = numberFrom(true);

const researchSchema = z.object({
  isHigherEducationInstitution: z.boolean().nullish(),
  officialName: z.string().nullish(),
  city: z.string().nullish(),
  state: z.string().nullish(),
  ownership: z.enum(["government", "private"]).nullish().catch(null),
  institutionType: z.enum(["university", "affiliated-college", "deemed-university"]).nullish().catch(null),
  affiliation: z.string().nullish(),
  website: z.string().nullish(),
  summary: z.string().nullish(),
  establishedYear: sourced(num),
  naacGrade: sourced(z.string()),
  hostelAnnualFeeInr: sourced(inr),
  programmes: z
    .array(
      z.object({
        name: z.string(),
        annualFeeInr: sourced(inr),
        totalFeeInr: sourced(inr),
        minClass12Percent: sourced(num),
        eligibility: sourced(z.string()),
        entranceExams: z.array(z.string()).nullish().catch(null),
      }),
    )
    .nullish()
    .catch(null),
  placements: z
    .object({ averageLPA: sourced(num), medianLPA: sourced(num), highestLPA: sourced(num), placementPercent: sourced(num), scope: z.string().nullish() })
    .nullish()
    .catch(null),
  recruiters: sourced(z.array(z.string())),
});
type Research = z.infer<typeof researchSchema>;

const BOUNDS = {
  annualFee: [2_000, 5_000_000],
  totalFee: [5_000, 10_000_000],
  minClass12: [30, 100],
  lpa: [0.5, 100],
  highest: [0.5, 500],
  percent: [1, 100],
  hostel: [5_000, 1_000_000],
  year: [1800, new Date().getFullYear()],
} as const;
const within = (v: number, b: readonly [number, number]) => Number.isFinite(v) && v >= b[0] && v <= b[1];

const hostOf = (u?: string | null) => {
  try {
    return u ? new URL(u).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};

export function needsEnrichment(c: College) {
  if (c.excluded) return false;
  const anyFee = c.courses.some((x) => x.annualFee?.length || x.totalFee?.length);
  const anyPlacement = !!(c.placements?.averageLPA?.length || c.placements?.medianLPA?.length || c.placements?.highestLPA?.length);
  const anyCutoff = c.courses.some((x) => x.minClass12Percent?.length);
  return !anyFee || !anyPlacement || !anyCutoff || !c.hostelAnnual?.length || !c.establishedYear?.length || !c.accreditation?.length || c.courses.length === 0;
}

function prompt(c: College) {
  return `Research this Indian higher-education institution using Google Search and report only facts you find on web pages.

Institution: ${c.name}
Location: ${c.city}, ${c.state}, India${c.website ? `\nWebsite: ${c.website}` : ""}

Find: official name, city, state, government or private, type (university / affiliated-college / deemed-university), affiliating university, official website, year established, NAAC grade, annual hostel fee, and for each of these programmes it offers (${PROGRAMME_NAMES.join(", ")}): annual tuition fee in rupees, total programme fee in rupees, minimum Class 12 percentage, eligibility summary and entrance exams. Also placement figures (average, median and highest package in LPA, placement percentage, and what they cover) and top recruiters, plus a one or two sentence factual summary.

Rules:
- Prefer the institution's own website, then NIRF/AICTE/UGC/NAAC pages, then well-known education portals.
- Every value must have the exact URL of the page you read it on in "sourceUrl", and "period" for the year or batch it refers to when stated.
- If you cannot find a value, use null. Never estimate or guess.
- Set isHigherEducationInstitution to false if this is not a college or university (for example a school, coaching centre, news page or company).

Reply with only this JSON (no markdown):
{"isHigherEducationInstitution":true,"officialName":null,"city":null,"state":null,"ownership":null,"institutionType":null,"affiliation":null,"website":null,"summary":null,
"establishedYear":{"value":0,"sourceUrl":"","period":null},"naacGrade":{"value":"","sourceUrl":"","period":null},"hostelAnnualFeeInr":null,
"programmes":[{"name":"BCA","annualFeeInr":{"value":0,"sourceUrl":"","period":"2025-26"},"totalFeeInr":null,"minClass12Percent":null,"eligibility":null,"entranceExams":[]}],
"placements":{"averageLPA":null,"medianLPA":null,"highestLPA":null,"placementPercent":null,"scope":null},
"recruiters":{"value":["..."],"sourceUrl":""}}`;
}

interface Ctx {
  college: College;
  groundingHosts: Set<string>;
  fallbackUrl: string;
  at: string;
}

function makeFact<T>(ctx: Ctx, v: { value: T; sourceUrl?: string | null; period?: string | null }): Fact<T> {
  let url = v.sourceUrl && /^https?:\/\//.test(v.sourceUrl) && !/vertexaisearch|google\.com\/search/.test(v.sourceUrl) ? v.sourceUrl : ctx.fallbackUrl;
  if (!url) url = ctx.college.website ?? "";
  const host = hostOf(url);
  const official = !!ctx.college.websiteHost && host.endsWith(ctx.college.websiteHost.replace(/^www\./, ""));
  return {
    value: v.value,
    sourceUrl: url,
    sourceName: host || "Web research",
    sourceCategory: official ? "official" : "aggregator",
    reportingPeriod: v.period ?? undefined,
    extractedAt: ctx.at,
    method: "web-research",
    status: "unverified",
    note: "Found by AI web research. Check the linked page before relying on it.",
  };
}

/** Adds a fact only when the field has none yet. */
function fill<T>(list: Fact<T>[] | undefined, fact: Fact<T> | null): Fact<T>[] | undefined {
  if (!fact) return list;
  if (list?.length) return list;
  return [fact];
}

function apply(c: College, r: Research, ctx: Ctx): { college: College; added: number } {
  const next: College = structuredClone(c);
  let added = 0;
  const count = <T>(before: Fact<T>[] | undefined, after: Fact<T>[] | undefined) => {
    if ((after?.length ?? 0) > (before?.length ?? 0)) added++;
    return after;
  };
  const numFact = (v: { value: number; sourceUrl?: string | null; period?: string | null } | null | undefined, b: readonly [number, number]) => (v && within(Number(v.value), b) ? makeFact(ctx, { ...v, value: Number(v.value) }) : null);

  if (r.establishedYear) next.establishedYear = count(next.establishedYear, fill(next.establishedYear, numFact(r.establishedYear, BOUNDS.year)));
  if (r.naacGrade?.value && /^(a\+\+|a\+|a|b\+\+|b\+|b|c)$/i.test(r.naacGrade.value.replace(/naac|grade|\s/gi, ""))) {
    const grade = `NAAC ${r.naacGrade.value.replace(/naac|grade|\s/gi, "").toUpperCase()}`;
    next.accreditation = count(next.accreditation, fill(next.accreditation, makeFact(ctx, { ...r.naacGrade, value: grade })));
  }
  if (r.hostelAnnualFeeInr) next.hostelAnnual = count(next.hostelAnnual, fill(next.hostelAnnual, numFact(r.hostelAnnualFeeInr, BOUNDS.hostel)));

  for (const p of r.programmes ?? []) {
    const prog = normaliseProgramme(p.name);
    if (!prog) continue;
    let course = next.courses.find((x) => x.name.toLowerCase() === prog.name.toLowerCase());
    const hasAny = p.annualFeeInr || p.totalFeeInr || p.minClass12Percent || p.eligibility;
    if (!course) {
      if (!hasAny) continue;
      course = { name: prog.name, level: prog.level, durationYears: prog.durationYears } as CollegeCourse;
      next.courses.push(course);
      added++;
    }
    let annual = numFact(p.annualFeeInr, BOUNDS.annualFee);
    let total = numFact(p.totalFeeInr, BOUNDS.totalFee);
    // A "total" that is really per-year (or vice versa) shows up as total < annual; drop the inconsistent one.
    if (annual && total && total < annual) total = null;
    if (!annual && total && course.durationYears) annual = makeFact(ctx, { value: Math.round(total.value / course.durationYears), sourceUrl: total.sourceUrl, period: total.reportingPeriod });
    if (annual && !p.annualFeeInr) annual.note = `Total programme fee divided by ${course.durationYears} years. ${annual.note}`;
    course.annualFee = count(course.annualFee, fill(course.annualFee, annual));
    course.totalFee = count(course.totalFee, fill(course.totalFee, total));
    course.minClass12Percent = count(course.minClass12Percent, fill(course.minClass12Percent, numFact(p.minClass12Percent, BOUNDS.minClass12)));
    if (p.eligibility?.value?.trim()) course.eligibility = count(course.eligibility, fill(course.eligibility, makeFact(ctx, { ...p.eligibility, value: p.eligibility.value.trim().slice(0, 300) })));
    if (!course.entranceExams?.length && p.entranceExams?.length) course.entranceExams = p.entranceExams.slice(0, 6).map((e) => e.slice(0, 60));
  }

  const pl = r.placements;
  if (pl && (pl.averageLPA || pl.medianLPA || pl.highestLPA || pl.placementPercent)) {
    const cur = next.placements ?? { scope: pl.scope?.slice(0, 120) || "As reported" };
    cur.averageLPA = count(cur.averageLPA, fill(cur.averageLPA, numFact(pl.averageLPA, BOUNDS.lpa)));
    cur.medianLPA = count(cur.medianLPA, fill(cur.medianLPA, numFact(pl.medianLPA, BOUNDS.lpa)));
    cur.highestLPA = count(cur.highestLPA, fill(cur.highestLPA, numFact(pl.highestLPA, BOUNDS.highest)));
    cur.placementPercent = count(cur.placementPercent, fill(cur.placementPercent, numFact(pl.placementPercent, BOUNDS.percent)));
    // Highest below average means the figures got mixed up; keep only what is consistent.
    const avg = cur.averageLPA?.[0]?.value, hi = cur.highestLPA?.[0]?.value;
    if (avg && hi && hi < avg) cur.highestLPA = cur.highestLPA?.filter((f) => f.method !== "web-research");
    next.placements = cur;
  }
  if (r.recruiters?.value?.length && !next.recruiters?.length) {
    next.recruiters = [makeFact(ctx, { ...r.recruiters, value: r.recruiters.value.slice(0, 12).map((x) => x.slice(0, 40)) })];
    added++;
  }

  // Identity: tidy names that came from search titles, fill blanks.
  if (r.officialName && r.officialName.length >= 6 && r.officialName.length <= 140 && (c.discovery || /[|–—]|home|official|welcome/i.test(c.name))) next.name = r.officialName.trim();
  if (r.ownership && c.discovery) next.ownership = r.ownership;
  if (r.institutionType && c.discovery) next.institutionType = r.institutionType;
  if (r.affiliation && !next.affiliation) next.affiliation = r.affiliation.slice(0, 120);
  if (r.website && !next.website && /^https?:\/\//.test(r.website)) {
    next.website = r.website;
    next.websiteHost = hostOf(r.website);
  }
  if (r.summary && !next.summary) next.summary = r.summary.slice(0, 400);
  return { college: next, added };
}

const inFlight = new Map<string, Promise<number>>();

/** Researches one college and saves what was found. Returns the number of fields filled. */
export function enrichCollege(id: string): Promise<number> {
  const running = inFlight.get(id);
  if (running) return running;
  const job = (async () => {
    const college = await db.get<College>(Collections.colleges, id);
    if (!college || !env.enrichColleges) return 0;
    const at = nowIso();
    try {
      const res = await webSearch(prompt(college));
      const raw = extractJson(res.text);
      const parsed = researchSchema.safeParse(raw);
      if (!parsed.success) {
        await db.update(Collections.colleges, id, { enrichment: { at, status: "no-data", note: "No usable answer" } });
        return 0;
      }
      const r = parsed.data;
      if (r.isHigherEducationInstitution === false) {
        await db.update(Collections.colleges, id, { excluded: true, visibility: "hidden", enrichment: { at, status: "not-a-college" }, updatedAt: at });
        await patchCachedCollege(id);
        return 0;
      }
      const hosts = new Set(res.sources.map((s) => s.title).filter(Boolean));
      const firstReal = [...hosts].find((h) => h.includes("."));
      const ctx: Ctx = { college, groundingHosts: hosts, fallbackUrl: firstReal ? `https://${firstReal}` : college.website ?? "", at };
      const { college: next, added } = apply(college, r, ctx);
      await db.set(Collections.colleges, id, {
        ...next,
        visibility: "public",
        dataStatus: next.dataStatus === "verified" ? "verified" : next.dataStatus,
        enrichment: { at, status: added ? "enriched" : "no-new-data", added, searches: res.queries.slice(0, 4), sources: res.sources.slice(0, 8).map((s) => s.title) },
        updatedAt: at,
      });
      await patchCachedCollege(id);
      return added;
    } catch (e) {
      const msg = (e as Error).message;
      console.warn(`[enrich] ${college.name}: ${msg}`);
      // Rate limits are retried later; other failures wait a week.
      if (!/busy|429|too long/i.test(msg)) await db.update(Collections.colleges, id, { enrichment: { at, status: "failed", note: msg.slice(0, 160) } });
      throw e;
    }
  })().finally(() => inFlight.delete(id));
  inFlight.set(id, job);
  return job;
}

const WEEK = 7 * 24 * 3600_000;
export const enrichmentDue = (c: College) => needsEnrichment(c) && (!c.enrichment?.at || Date.now() - Date.parse(c.enrichment.at) > WEEK);

export const isEnriching = (id: string) => inFlight.has(id);

/** Starts research in the background when someone opens a college that is missing data. Returns true while research is running. */
export function enrichInBackground(c: College) {
  if (inFlight.has(c.id)) return true;
  if (!env.enrichColleges || !enrichmentDue(c)) return false;
  void enrichCollege(c.id).catch(() => undefined);
  return true;
}

let queueRunning = false;
export const enrichQueueStatus = { total: 0, done: 0, filled: 0, running: false };

/** Works through every college that needs data, a few at a time, pausing on rate limits. */
export async function runEnrichmentQueue(opts: { concurrency?: number; log?: (m: string) => void; limit?: number } = {}) {
  if (queueRunning || !env.enrichColleges) return enrichQueueStatus;
  queueRunning = true;
  enrichQueueStatus.running = true;
  const log = opts.log ?? ((m: string) => console.log(`[enrich] ${m}`));
  try {
    const all = (await db.list<College>(Collections.colleges)).filter(enrichmentDue);
    // Colleges with the least data first.
    const score = (c: College) => (c.courses.some((x) => x.annualFee?.length) ? 2 : 0) + (c.placements?.averageLPA?.length ? 1 : 0);
    const todo = all.sort((a, b) => score(a) - score(b)).slice(0, opts.limit ?? all.length);
    Object.assign(enrichQueueStatus, { total: todo.length, done: 0, filled: 0 });
    if (!todo.length) return enrichQueueStatus;
    log(`researching ${todo.length} colleges with missing data`);
    let i = 0;
    let backoff = 0;
    const worker = async () => {
      while (i < todo.length) {
        const c = todo[i++];
        try {
          const added = await enrichCollege(c.id);
          enrichQueueStatus.filled += added;
          backoff = 0;
        } catch (e) {
          if (/busy|429/i.test((e as Error).message)) {
            backoff = Math.min(60_000, backoff ? backoff * 2 : 15_000);
            log(`rate limited, waiting ${backoff / 1000}s`);
            await new Promise((r) => setTimeout(r, backoff));
            todo.push(c);
          }
        }
        enrichQueueStatus.done++;
        if (enrichQueueStatus.done % 10 === 0 || enrichQueueStatus.done === todo.length) log(`${enrichQueueStatus.done}/${todo.length} colleges, ${enrichQueueStatus.filled} fields filled`);
        // Paced to stay well inside the AI provider's per-minute limits, leaving room for students' live AI requests.
        await new Promise((r) => setTimeout(r, env.ENRICH_INTERVAL_MS));
      }
    };
    await Promise.all(Array.from({ length: opts.concurrency ?? 1 }, worker));
    return enrichQueueStatus;
  } finally {
    queueRunning = false;
    enrichQueueStatus.running = false;
  }
}
