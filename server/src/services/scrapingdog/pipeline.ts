import { Collections, db } from "../../db";
import { env } from "../../config/env";
import { HttpError, nowIso } from "../../lib/http";
import { catalog, invalidateCatalog } from "../catalog";
import { extractCollegeFacts, extractionSchema } from "../ai/services";
import { cleanHtml } from "./html";
import { ruleExtract } from "./ruleExtract";
import { normaliseProgramme } from "../../seed/india";
import { googleJobs, hashUrl, scrapePage } from "./client";
import type { College, Fact, Opportunity, Skill } from "../../types/domain";
import type { z } from "zod";

/**
 * College data pipeline:
 * discover (admin supplies URL) → validate → Scrapingdog fetch → clean/parse → AI extraction
 * → normalise → store evidence with provenance → human review → merge into the college record.
 * The cleaned page text is stored once, so re-running extraction never spends credits again.
 */

export interface SourceEvidence {
  id: string;
  url: string;
  collegeId?: string;
  title: string;
  text: string;
  tableCount: number;
  relevantLinks: { url: string; label: string }[];
  fetchedAt: string;
  method: "scrapingdog-static" | "scrapingdog-dynamic";
  bytes: number;
}

export async function fetchEvidence(url: string, opts: { collegeId?: string; dynamic?: boolean; force?: boolean; uid: string }) {
  const id = hashUrl(url);
  const existing = await db.get<SourceEvidence>(Collections.sourceEvidence, id);
  if (existing && !opts.force) return { evidence: existing, fromCache: true, creditsSpent: 0 };

  const html = await scrapePage(url, { dynamic: opts.dynamic, triggeredBy: opts.uid });
  const cleaned = cleanHtml(html, url);
  const evidence: Omit<SourceEvidence, "id"> = {
    url,
    collegeId: opts.collegeId,
    title: cleaned.title,
    text: cleaned.text,
    tableCount: cleaned.tableCount,
    relevantLinks: cleaned.relevantLinks,
    fetchedAt: nowIso(),
    method: opts.dynamic ? "scrapingdog-dynamic" : "scrapingdog-static",
    bytes: html.length,
  };
  await db.set(Collections.sourceEvidence, id, evidence);
  return { evidence: { id, ...evidence }, fromCache: false, creditsSpent: opts.dynamic ? 5 : 1 };
}

export interface ExtractionReview {
  id: string;
  collegeId: string;
  evidenceId: string;
  url: string;
  sourceCategory: "official" | "aggregator";
  status: "pending" | "applied" | "discarded";
  result: z.infer<typeof extractionSchema> | null;
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export async function runCollegeExtraction(input: { collegeId: string; url: string; dynamic?: boolean; force?: boolean; uid: string }) {
  const college = await db.get<College>(Collections.colleges, input.collegeId);
  if (!college) throw new HttpError(404, "College not found");
  const { evidence, fromCache, creditsSpent } = await fetchEvidence(input.url, input);

  const official = !!college.website && sameSite(college.website, input.url);
  let result: ExtractionReview["result"] = null;
  let aiNote: string | null = null;
  if (env.aiExtractPages) {
    try {
      result = await extractCollegeFacts(input.uid, college.name, input.url, evidence.text, evidence.relevantLinks);
    } catch (e) {
      result = ruleExtract(evidence.text, evidence.relevantLinks);
      aiNote = `AI extraction failed (${(e as Error).message}); used rule-based extraction instead.`;
    }
  } else {
    result = ruleExtract(evidence.text, evidence.relevantLinks);
    aiNote = env.aiConfigured
      ? `Extracted with rule-based patterns (free). Click "Run AI extraction" to read this saved page with AI as well (${env.aiProvider === "scrapingdog" ? `${env.SCRAPINGDOG_AI_CREDITS} credits` : "no Scrapingdog credits"}).`
      : "Extracted with rule-based patterns because no AI provider is configured.";
  }

  const review: Omit<ExtractionReview, "id"> = {
    collegeId: college.id,
    evidenceId: evidence.id,
    url: input.url,
    sourceCategory: official ? "official" : "aggregator",
    status: "pending",
    result,
    createdAt: nowIso(),
  };
  const reviewId = await db.add(Collections.extractionReviews, review);
  if (!college.website || official) {
    await db.update(Collections.colleges, college.id, { dataStatus: "scraped", scrapedAt: nowIso(), updatedAt: nowIso() });
  }
  return {
    reviewId,
    fromCache,
    creditsSpent,
    sourceCategory: review.sourceCategory,
    evidence: { id: evidence.id, title: evidence.title, bytes: evidence.bytes, tableCount: evidence.tableCount, preview: evidence.text.slice(0, 1200) },
    result,
    aiNote,
  };
}

/** Plausibility bounds: values outside these are almost certainly extraction errors and are never applied. */
const BOUNDS: Record<string, [number, number]> = {
  "course.totalFee": [5_000, 10_000_000],
  "course.annualFee": [2_000, 5_000_000],
  "course.minClass12Percent": [30, 100],
  "course.seats": [5, 5_000],
  hostelAnnual: [5_000, 1_000_000],
  "placements.medianLPA": [0.5, 100],
  "placements.averageLPA": [0.5, 100],
  "placements.highestLPA": [0.5, 500],
  "placements.placementPercent": [1, 100],
  establishedYear: [1800, new Date().getFullYear()],
};
type ExtractedFact = NonNullable<ExtractionReview["result"]>["facts"][number];
export function factProblem(f: ExtractedFact): string | null {
  if (!f.evidenceQuote?.trim()) return "no evidence quote";
  if (f.field.startsWith("course.") && !normaliseProgramme(f.programme)) return "programme not recognised";
  const b = BOUNDS[f.field];
  if (b) {
    if (f.numericValue === null || f.numericValue === undefined) return "missing number";
    if (f.numericValue < b[0] || f.numericValue > b[1]) return `value ${f.numericValue} outside plausible range`;
  } else if (!f.textValue?.trim()) return "missing text";
  return null;
}

function factListFor(field: string, college: College, course: College["courses"][number] | null): Fact<unknown>[] | undefined {
  const k = field.split(".")[1];
  if (field.startsWith("course.")) return course?.[k as "totalFee"] as Fact<unknown>[] | undefined;
  if (field.startsWith("placements.")) return college.placements?.[k as "medianLPA"] as Fact<unknown>[] | undefined;
  return college[field as "hostelAnnual"] as Fact<unknown>[] | undefined;
}

/** Applies selected extracted facts to the college record as new, unverified Facts with provenance. */
export async function applyReview(reviewId: string, factIndexes: number[], uid: string) {
  const review = await db.get<ExtractionReview>(Collections.extractionReviews, reviewId);
  if (!review) throw new HttpError(404, "Review not found");
  if (review.status !== "pending") throw new HttpError(409, "This review was already decided.");
  const college = await db.get<College>(Collections.colleges, review.collegeId);
  if (!college || !review.result) throw new HttpError(400, "Nothing to apply.");

  const evidence = await db.get<SourceEvidence>(Collections.sourceEvidence, review.evidenceId);
  const sourceName = review.sourceCategory === "official" ? `${college.shortName ?? college.name} official website` : new URL(review.url).hostname;
  college.placements ??= { scope: "As stated on source page" };
  const courseFor = (programme: string | null) => {
    const p = normaliseProgramme(programme);
    if (!p) return null;
    let c = college.courses.find((x) => x.name === p.name);
    if (!c) {
      c = { name: p.name, level: p.level, durationYears: p.durationYears };
      college.courses.push(c);
    }
    return c;
  };

  let applied = 0;
  const skipped: { index: number; reason: string }[] = [];
  for (const i of factIndexes) {
    const f = review.result.facts[i];
    if (!f) continue;
    const problem = factProblem(f);
    if (problem) {
      skipped.push({ index: i, reason: problem });
      continue;
    }
    const mk = <T>(value: T): Fact<T> => ({
      value,
      sourceUrl: review.url,
      sourceName,
      sourceCategory: review.sourceCategory,
      reportingPeriod: f.reportingPeriod ?? undefined,
      extractedAt: evidence?.fetchedAt ?? nowIso(),
      method: "scrapingdog",
      status: "unverified",
      note: [f.scopeNote, `Evidence: "${f.evidenceQuote}"`].filter(Boolean).join(" · "),
    });
    const num = f.numericValue as number;
    const txt = f.textValue as string;
    const course = f.field.startsWith("course.") ? courseFor(f.programme) : null;
    const host = new URL(review.url).hostname;
    const target = factListFor(f.field, college, course);
    if (target?.some((x) => String(x.value) === String(f.numericValue ?? f.textValue) && new URL(x.sourceUrl).hostname === host)) {
      skipped.push({ index: i, reason: "duplicate of a value already recorded from this site" });
      continue;
    }
    switch (f.field) {
      case "course.totalFee": (course!.totalFee ??= []).push(mk(num)); break;
      case "course.annualFee": (course!.annualFee ??= []).push(mk(num)); break;
      case "course.minClass12Percent": (course!.minClass12Percent ??= []).push(mk(num)); break;
      case "course.seats": (course!.seats ??= []).push(mk(num)); break;
      case "course.eligibility": (course!.eligibility ??= []).push(mk(txt)); break;
      case "course.admissionMode": (course!.admissionMode ??= []).push(mk(txt)); break;
      case "hostelAnnual": (college.hostelAnnual ??= []).push(mk(num)); break;
      case "placements.medianLPA": (college.placements.medianLPA ??= []).push(mk(num)); break;
      case "placements.averageLPA": (college.placements.averageLPA ??= []).push(mk(num)); break;
      case "placements.highestLPA": (college.placements.highestLPA ??= []).push(mk(num)); break;
      case "placements.placementPercent": (college.placements.placementPercent ??= []).push(mk(num)); break;
      case "accreditation": (college.accreditation ??= []).push(mk(txt)); break;
      case "establishedYear": (college.establishedYear ??= []).push(mk(num)); break;
    }
    applied++;
  }
  if (applied > 0) college.visibility = "public";
  college.updatedAt = nowIso();
  await db.set(Collections.colleges, college.id, college);
  await db.update(Collections.extractionReviews, reviewId, { status: "applied", decidedAt: nowIso(), decidedBy: uid, appliedCount: applied, skipped });
  invalidateCatalog(Collections.colleges);
  return Object.assign(college, { _applied: applied, _skipped: skipped });
}

/**
 * Bulk-applies pending reviews. At India scale a person cannot click through every fact,
 * so this applies only facts that pass every guard: official source (by default), a verbatim
 * evidence quote, a recognised programme and a plausible value. They stay "unverified".
 */
export async function bulkApply(opts: { uid: string; officialOnly: boolean; collegeId?: string; campaignId?: string; limit?: number }) {
  let reviews = await db.list<ExtractionReview>(Collections.extractionReviews, { where: [["status", "==", "pending"]] });
  if (opts.collegeId) reviews = reviews.filter((r) => r.collegeId === opts.collegeId);
  if (opts.campaignId) {
    const ids = new Set((await db.list<College>(Collections.colleges, { where: [["discovery.campaignId", "==", opts.campaignId]] })).map((c) => c.id));
    reviews = reviews.filter((r) => ids.has(r.collegeId));
  }
  let reviewsApplied = 0;
  let factsApplied = 0;
  let factsSkipped = 0;
  for (const r of reviews.slice(0, opts.limit ?? 500)) {
    if (!r.result || (opts.officialOnly && r.sourceCategory !== "official")) continue;
    const good = r.result.facts.map((f, i) => (factProblem(f) ? -1 : i)).filter((i) => i >= 0);
    factsSkipped += r.result.facts.length - good.length;
    if (!good.length) continue;
    const res = await applyReview(r.id, good, opts.uid);
    reviewsApplied++;
    factsApplied += res._applied;
  }
  return { reviewsConsidered: reviews.length, reviewsApplied, factsApplied, factsSkipped };
}

function sameSite(a: string, b: string) {
  const root = (u: string) => new URL(u).hostname.replace(/^www\./, "").split(".").slice(-3).join(".");
  try {
    const ra = root(a);
    const rb = root(b);
    return ra === rb || rb.endsWith(`.${ra}`) || ra.endsWith(`.${rb}`);
  } catch {
    return false;
  }
}

// ───────────────────────── Opportunities (Google Jobs via Scrapingdog) ─────────────────────────

export async function searchOpportunities(query: string, uid: string, opts: { force?: boolean } = {}) {
  const key = hashUrl(`jobs:${query}`);
  const cached = await db.get<{ query: string; fetchedAt: string; ids: string[] }>(Collections.searchCache, key);
  const fresh = cached && Date.now() - Date.parse(cached.fetchedAt) < env.JOB_SEARCH_CACHE_HOURS * 3600_000;
  if (cached && fresh && !opts.force) {
    const rows = await Promise.all(cached.ids.map((id) => db.get<Opportunity>(Collections.opportunities, id)));
    return { fromCache: true, fetchedAt: cached.fetchedAt, creditsSpent: 0, results: rows.filter(Boolean) as Opportunity[] };
  }

  const data = await googleJobs(query, { triggeredBy: uid });
  const skills = await catalog.skills();
  const fetchedAt = nowIso();
  const results: Opportunity[] = [];
  for (const j of data.jobs_results ?? []) {
    if (!j.title || !j.company_name) continue;
    const id = hashUrl(`${j.title}|${j.company_name}|${j.location ?? ""}`);
    const text = `${j.title} ${j.description ?? ""} ${(j.extensions ?? []).join(" ")}`;
    const opp: Opportunity = {
      id,
      kind: /intern/i.test(`${j.title} ${(j.extensions ?? []).join(" ")}`) ? "internship" : "job",
      title: j.title,
      company: j.company_name,
      location: j.location ?? "Not stated",
      via: j.via,
      description: j.description?.slice(0, 4000),
      extensions: j.extensions ?? [],
      applyLinks: (j.apply_links ?? j.apply_options ?? [])
        .filter((l): l is { title: string; link: string } => !!l.link)
        .map((l) => ({ title: l.title ?? "Apply", link: l.link })),
      skillsDetected: detectSkills(text, skills),
      query,
      source: { name: "Google Jobs", api: "scrapingdog-google-jobs", fetchedAt },
    };
    await db.set(Collections.opportunities, id, opp);
    results.push(opp);
  }
  await db.set(Collections.searchCache, key, { query, fetchedAt, ids: results.map((r) => r.id) });
  return { fromCache: false, fetchedAt, creditsSpent: 5, results };
}

const SKILL_ALIASES: Record<string, string[]> = {
  javascript: ["javascript", " js ", "es6"],
  react: ["react"],
  nodejs: ["node.js", "nodejs", "node js"],
  express: ["express"],
  "html-css": ["html", "css"],
  typescript: ["typescript"],
  nosql: ["mongodb", "firestore", "nosql"],
  "sql-basics": ["sql", "mysql", "postgres"],
  git: ["git"],
  "python-basics": ["python"],
  flutter: ["flutter"],
  dart: ["dart"],
  kotlin: ["kotlin"],
  android: ["android"],
  firebase: ["firebase"],
  docker: ["docker"],
  "aws-core": ["aws", "amazon web services"],
  "cloud-fundamentals": ["cloud", "azure", "gcp"],
  "rest-apis": ["rest", "api"],
  "dsa-basics": ["data structures", "algorithms", "dsa"],
  oop: ["oop", "object oriented", "object-oriented"],
  "power-bi": ["power bi"],
  "excel-sheets": ["excel"],
  pandas: ["pandas"],
  "ml-basics": ["machine learning"],
  communication: ["communication"],
  cpp: ["c++"],
  "security-fundamentals": ["security"],
  nextjs: ["next.js", "nextjs"],
  testing: ["testing", "jest"],
};

export function detectSkills(text: string, skills: Skill[]): string[] {
  const t = ` ${text.toLowerCase()} `;
  const known = new Set(skills.map((s) => s.id));
  return Object.entries(SKILL_ALIASES)
    .filter(([id, aliases]) => known.has(id) && aliases.some((a) => t.includes(a)))
    .map(([id]) => id);
}

// ───────────────────────── Discover-and-scrape (next phase) ─────────────────────────

const LINK_WEIGHTS: [RegExp, number][] = [
  [/fee/i, 4],
  [/bca|computer application/i, 4],
  [/placement/i, 3],
  [/admission/i, 2],
  [/eligib/i, 2],
  [/scholarship/i, 1],
  [/hostel/i, 1],
  [/program|course/i, 1],
];

/** Ranks a page's internal links by how likely they are to hold BCA fee, admission or placement data. */
export function rankLinks(links: { url: string; label: string }[], max: number) {
  return links
    .filter((l) => !/\.(pdf|jpe?g|png|docx?|xlsx?|zip)(\?|$)/i.test(l.url))
    .map((l) => ({ ...l, score: LINK_WEIGHTS.reduce((s, [re, w]) => s + (re.test(`${l.label} ${l.url}`) ? w : 0), 0) }))
    .filter((l) => l.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}

/**
 * Starts from the college's official homepage, follows the most relevant internal links and runs
 * extraction on each. Cost: 1 credit for the homepage (0 if cached) + 1 per new page (static mode).
 * Every result lands in the review queue; nothing reaches students until an admin applies it.
 */
export async function discoverAndScrape(collegeId: string, opts: { uid: string; maxPages?: number; dynamic?: boolean }) {
  const college = await db.get<College>(Collections.colleges, collegeId);
  if (!college) throw new HttpError(404, "College not found");
  if (!college.website) throw new HttpError(400, `${college.name} has no official website set. Add it in Admin → Colleges first.`, "no_website");
  const maxPages = opts.maxPages ?? 2;
  const perPage = opts.dynamic ? 5 : 1;
  const { getCreditSummary } = await import("./client");
  const credits = await getCreditSummary();
  const homeCached = !!(await db.get(Collections.sourceEvidence, hashUrl(college.website)));
  const worstCase = (homeCached ? 0 : perPage) + maxPages * perPage;
  if (credits.used + worstCase > credits.cap) {
    throw new HttpError(429, `This needs up to ${worstCase} credits but only ${credits.cap - credits.used} remain under the cap.`, "credit_cap_reached", credits);
  }

  const steps: { url: string; label: string; status: "ok" | "failed"; reviewId?: string; creditsSpent: number; fromCache?: boolean; facts?: number; error?: string }[] = [];
  const home = await runCollegeExtraction({ collegeId, url: college.website, dynamic: opts.dynamic, uid: opts.uid });
  steps.push({ url: college.website, label: "Homepage", status: "ok", reviewId: home.reviewId, creditsSpent: home.creditsSpent, fromCache: home.fromCache, facts: home.result?.facts.length });

  const evidence = await db.get<SourceEvidence>(Collections.sourceEvidence, hashUrl(college.website));
  // A college whose official homepage loads and looks like an institution becomes visible to students,
  // even before fees are found; its page then shows which figures are still missing.
  if (college.visibility === "hidden" && evidence && /(college|university|institute|vidyalaya|vidyapeeth|school|academy|campus|admission)/i.test(`${evidence.title} ${evidence.text.slice(0, 3000)}`)) {
    await db.update(Collections.colleges, collegeId, { visibility: "public", updatedAt: nowIso() });
    invalidateCatalog(Collections.colleges);
  }
  const aiPicked = (home.result?.usefulLinks ?? []).map((l) => ({ url: l.url, label: l.why }));
  const candidates = rankLinks([...aiPicked, ...(evidence?.relevantLinks ?? [])], maxPages * 2)
    .filter((l, i, arr) => arr.findIndex((x) => x.url === l.url) === i && l.url !== college.website)
    .slice(0, maxPages);

  for (const link of candidates) {
    try {
      const r = await runCollegeExtraction({ collegeId, url: link.url, dynamic: opts.dynamic, uid: opts.uid });
      steps.push({ url: link.url, label: link.label, status: "ok", reviewId: r.reviewId, creditsSpent: r.creditsSpent, fromCache: r.fromCache, facts: r.result?.facts.length });
    } catch (e) {
      steps.push({ url: link.url, label: link.label, status: "failed", creditsSpent: 0, error: (e as Error).message });
      if (e instanceof HttpError && ["credit_cap_reached", "scrapingdog_quota", "scrapingdog_auth"].includes(e.code)) break;
    }
  }
  return {
    college: college.name,
    steps,
    creditsSpent: steps.reduce((s, x) => s + x.creditsSpent, 0),
    linksConsidered: candidates.length,
    note: env.aiExtractPages ? null : "Facts were extracted with free rule-based patterns. Open a page in the review queue and click \"Run AI extraction\" to read it with AI too.",
  };
}

/** Runs (or re-runs) AI extraction for a review using the saved page text. Costs no Scrapingdog credits. */
export async function reextractReview(reviewId: string, uid: string) {
  const review = await db.get<ExtractionReview>(Collections.extractionReviews, reviewId);
  if (!review) throw new HttpError(404, "Review not found");
  if (review.status !== "pending") throw new HttpError(409, "This review was already decided.");
  const evidence = await db.get<SourceEvidence>(Collections.sourceEvidence, review.evidenceId);
  const college = await db.get<College>(Collections.colleges, review.collegeId);
  if (!evidence || !college) throw new HttpError(404, "Saved page not found");
  const result = env.aiConfigured ? await extractCollegeFacts(uid, college.name, review.url, evidence.text, evidence.relevantLinks) : ruleExtract(evidence.text, evidence.relevantLinks);
  await db.update(Collections.extractionReviews, reviewId, { result });
  return { reviewId, result };
}
