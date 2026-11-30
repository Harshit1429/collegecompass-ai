import { Collections, db } from "../../db";
import { nowIso, slugify } from "../../lib/http";
import { invalidateCatalog } from "../catalog";
import { googleSearch } from "./client";
import { NON_OFFICIAL_DOMAINS, normaliseProgramme } from "../../seed/india";
import type { College } from "../../types/domain";

/**
 * Finds official college websites with Google Search (via Scrapingdog), never by scraping
 * aggregator portals. Each search costs 5 credits and returns up to 10 results.
 * New colleges are created hidden; they appear to students only after sourced facts are applied.
 */

const EXCLUDE = ["shiksha.com", "collegedunia.com", "careers360.com", "collegedekho.com", "getmyuni.com"].map((d) => `-site:${d}`).join(" ");
const INSTITUTION = /(college|university|institute|vidyalaya|vidyapeeth|mahavidyalaya|school of|academy|polytechnic|iit|nit|iiit)/i;

export const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

export function isLikelyOfficial(link: string, title: string) {
  const host = hostOf(link);
  if (!host) return false;
  if (NON_OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`) || host.includes(d))) return false;
  if (/\.(ac|edu)\.in$|\.edu$|\.ac\.[a-z]{2}$/.test(host)) return true;
  return INSTITUTION.test(title) || INSTITUTION.test(host);
}

/** Picks the institution name out of a search result title like "Home | ABC College of Engineering, Pune". */
export function nameFromTitle(title: string) {
  const parts = title.split(/\s[|\-–—:]\s|\|/).map((p) => p.trim()).filter(Boolean);
  const best = parts.find((p) => INSTITUTION.test(p)) ?? parts.sort((a, b) => b.length - a.length)[0] ?? title;
  return best.replace(/^(home|welcome to|official website( of)?)\s*/i, "").replace(/\s+/g, " ").trim().slice(0, 140);
}

export interface DiscoveryResult {
  query: string;
  results: number;
  created: { id: string; name: string; website: string }[];
  existing: { id: string; name: string }[];
  rejected: { link: string; reason: string }[];
}

export async function discoverColleges(opts: { programme: string; city: string; state: string; page?: number; uid: string; campaignId?: string }): Promise<DiscoveryResult> {
  const programme = normaliseProgramme(opts.programme);
  const term = programme?.searchTerm ?? opts.programme;
  const query = `${term} colleges in ${opts.city} ${opts.state} official website ${EXCLUDE}`;
  const data = await googleSearch(query, { page: opts.page ?? 0, triggeredBy: opts.uid });

  const all = await db.list<College>(Collections.colleges);
  const byHost = new Map(all.filter((c) => c.website).map((c) => [c.websiteHost ?? hostOf(c.website!), c]));
  const out: DiscoveryResult = { query, results: data.organic_results?.length ?? 0, created: [], existing: [], rejected: [] };

  for (const r of data.organic_results ?? []) {
    if (!r.link || !r.title) continue;
    if (!isLikelyOfficial(r.link, r.title)) {
      out.rejected.push({ link: r.link, reason: "not an official institution site" });
      continue;
    }
    const host = hostOf(r.link);
    const known = byHost.get(host);
    if (known) {
      // Record that this college offers the programme (no fees implied).
      if (programme && !known.courses.some((c) => c.name === programme.name)) {
        known.courses.push({ name: programme.name, level: programme.level, durationYears: programme.durationYears });
        await db.update(Collections.colleges, known.id, { courses: known.courses, updatedAt: nowIso() });
      }
      out.existing.push({ id: known.id, name: known.name });
      continue;
    }
    const name = nameFromTitle(r.title);
    let id = slugify(name.toLowerCase().includes(opts.city.toLowerCase()) ? name : `${name}-${opts.city}`).slice(0, 90);
    if (all.some((c) => c.id === id)) id = `${id}-${host.split(".")[0]}`;
    const college: College = {
      id,
      slug: id,
      name,
      city: opts.city,
      state: opts.state,
      ownership: /government|govt|state university|central university/i.test(`${r.title} ${r.snippet ?? ""}`) ? "government" : "private",
      institutionType: /university|vidyapeeth/i.test(name) ? "university" : "affiliated-college",
      website: `https://${new URL(r.link).hostname}/`,
      websiteHost: host,
      courses: programme ? [{ name: programme.name, level: programme.level, durationYears: programme.durationYears }] : [],
      summary: r.snippet?.slice(0, 300),
      dataStatus: "seeded-research",
      visibility: "hidden",
      discovery: { campaignId: opts.campaignId, query, title: r.title, snippet: r.snippet, foundAt: nowIso() },
      scrapedAt: null,
      lastVerifiedAt: null,
      updatedAt: nowIso(),
    };
    await db.set(Collections.colleges, id, college);
    byHost.set(host, college);
    all.push(college);
    out.created.push({ id, name, website: college.website! });
  }
  invalidateCatalog(Collections.colleges);
  return out;
}
