import { Collections, db } from "../../db";
import { env } from "../../config/env";
import { HttpError, nowIso } from "../../lib/http";
import { catalog, invalidateCatalog } from "../catalog";
import { extractCollegeFacts, extractionSchema } from "../ai/services";
import { cleanHtml } from "./html";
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
  if (env.openaiConfigured) {
    result = await extractCollegeFacts(input.uid, college.name, input.url, evidence.text, evidence.relevantLinks);
  } else {
    aiNote = "OpenAI is not configured, so the page was stored but no facts were extracted. Add OPENAI_API_KEY and re-run (no Scrapingdog credits needed).";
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
    await db.update(Collections.colleges, college.id, { dataStatus: "scraped", updatedAt: nowIso() });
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

/** Applies selected extracted facts to the college record as new, unverified Facts with provenance. */
export async function applyReview(reviewId: string, factIndexes: number[], uid: string) {
  const review = await db.get<ExtractionReview>(Collections.extractionReviews, reviewId);
  if (!review) throw new HttpError(404, "Review not found");
  if (review.status !== "pending") throw new HttpError(409, "This review was already decided.");
  const college = await db.get<College>(Collections.colleges, review.collegeId);
  if (!college || !review.result) throw new HttpError(400, "Nothing to apply.");

  const evidence = await db.get<SourceEvidence>(Collections.sourceEvidence, review.evidenceId);
  const sourceName = review.sourceCategory === "official" ? `${college.shortName ?? college.name} official website` : new URL(review.url).hostname;
  let bca = college.courses.find((c) => c.name === "BCA");
  if (!bca) {
    bca = { name: "BCA", level: "UG", durationYears: 3 };
    college.courses.push(bca);
  }
  college.placements ??= { scope: "As stated on source page" };

  for (const i of factIndexes) {
    const f = review.result.facts[i];
    if (!f) continue;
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
    const num = f.numericValue;
    const txt = f.textValue;
    switch (f.field) {
      case "bca.totalFee": if (num) (bca.totalFee ??= []).push(mk(num)); break;
      case "bca.annualFee": if (num) (bca.annualFee ??= []).push(mk(num)); break;
      case "bca.minClass12Percent": if (num) (bca.minClass12Percent ??= []).push(mk(num)); break;
      case "bca.seats": if (num) (bca.seats ??= []).push(mk(num)); break;
      case "bca.eligibility": if (txt) (bca.eligibility ??= []).push(mk(txt)); break;
      case "bca.admissionMode": if (txt) (bca.admissionMode ??= []).push(mk(txt)); break;
      case "hostelAnnual": if (num) (college.hostelAnnual ??= []).push(mk(num)); break;
      case "placements.medianLPA": if (num) (college.placements.medianLPA ??= []).push(mk(num)); break;
      case "placements.averageLPA": if (num) (college.placements.averageLPA ??= []).push(mk(num)); break;
      case "placements.highestLPA": if (num) (college.placements.highestLPA ??= []).push(mk(num)); break;
      case "placements.placementPercent": if (num) (college.placements.placementPercent ??= []).push(mk(num)); break;
      case "accreditation": if (txt) (college.accreditation ??= []).push(mk(txt)); break;
      case "establishedYear": if (num) (college.establishedYear ??= []).push(mk(num)); break;
    }
  }
  college.updatedAt = nowIso();
  await db.set(Collections.colleges, college.id, college);
  await db.update(Collections.extractionReviews, reviewId, { status: "applied", decidedAt: nowIso(), decidedBy: uid });
  invalidateCatalog(Collections.colleges);
  return college;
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
    note: env.openaiConfigured ? null : "Pages were saved but not extracted because OpenAI is not configured. After adding OPENAI_API_KEY, use 'Run AI extraction' on each review (no credits needed).",
  };
}

/** Runs (or re-runs) AI extraction for a review using the saved page text. Costs no Scrapingdog credits. */
export async function reextractReview(reviewId: string, uid: string) {
  if (!env.openaiConfigured) throw new HttpError(503, "OpenAI is not configured on this server. Set OPENAI_API_KEY.", "not_configured");
  const review = await db.get<ExtractionReview>(Collections.extractionReviews, reviewId);
  if (!review) throw new HttpError(404, "Review not found");
  if (review.status !== "pending") throw new HttpError(409, "This review was already decided.");
  const evidence = await db.get<SourceEvidence>(Collections.sourceEvidence, review.evidenceId);
  const college = await db.get<College>(Collections.colleges, review.collegeId);
  if (!evidence || !college) throw new HttpError(404, "Saved page not found");
  const result = await extractCollegeFacts(uid, college.name, review.url, evidence.text, evidence.relevantLinks);
  await db.update(Collections.extractionReviews, reviewId, { result });
  return { reviewId, result };
}
