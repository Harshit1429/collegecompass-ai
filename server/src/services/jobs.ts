import { z } from "zod";
import { env } from "../config/env";
import { Collections, db } from "../db";
import { nowIso } from "../lib/http";
import type { Opportunity } from "../types/domain";
import { webSearch } from "./ai/webSearch";
import { extractJson } from "./ai/scrapingdogAi";
import { catalog } from "./catalog";
import { detectSkills, searchOpportunities } from "./scrapingdog/pipeline";
import { hashUrl } from "./scrapingdog/client";

/**
 * Job search that never blocks the page: a search starts in the background and the client polls.
 * Source 1: Google Jobs via Scrapingdog. Source 2 (if that fails or finds nothing): AI web search, which
 * Google Search, which must return the listing page for every opening.
 */

type Status = { status: "running" | "done" | "failed"; query: string; startedAt: string; finishedAt?: string; source?: string; results?: Opportunity[]; error?: string; fromCache?: boolean };
const searches = new Map<string, Status>();

const webJobs = z.object({
  jobs: z
    .array(
      z.object({
        title: z.string(),
        company: z.string(),
        location: z.string().nullish(),
        kind: z.string().nullish(),
        url: z.string(),
        posted: z.string().nullish(),
        pay: z.string().nullish(),
        summary: z.string().nullish(),
      }),
    )
    .catch([]),
});

async function geminiJobs(query: string): Promise<Opportunity[]> {
  const res = await webSearch(`Use Google Search to find up to 12 real, currently open internship or job listings in India for: "${query}".
Prefer listings posted in the last 30 days on company career pages, LinkedIn, Naukri, Internshala, Indeed, Foundit, Wellfound or Cutshort.
For each listing give the direct URL of the listing page you found. Do not invent listings, companies or links; skip anything without a real URL.
Reply with only JSON: {"jobs":[{"title":"","company":"","location":"","kind":"internship or job","url":"https://...","posted":"e.g. 3 days ago or null","pay":"stipend or salary if stated, else null","summary":"one sentence on the role and key skills"}]}`);
  const parsed = webJobs.safeParse(extractJson(res.text));
  if (!parsed.success) return [];
  const skills = await catalog.skills();
  const fetchedAt = nowIso();
  const out: Opportunity[] = [];
  for (const j of parsed.data.jobs) {
    if (!/^https?:\/\//.test(j.url) || /vertexaisearch|google\.com\/search/.test(j.url)) continue;
    const id = hashUrl(`${j.title}|${j.company}|${j.location ?? ""}`);
    let host = "";
    try {
      host = new URL(j.url).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    const opp: Opportunity = {
      id,
      kind: /intern/i.test(`${j.kind ?? ""} ${j.title}`) ? "internship" : "job",
      title: j.title.slice(0, 160),
      company: j.company.slice(0, 120),
      location: j.location?.slice(0, 120) || "India",
      via: host,
      description: j.summary?.slice(0, 600) ?? undefined,
      extensions: [j.posted, j.pay].filter(Boolean) as string[],
      applyLinks: [{ title: `View on ${host}`, link: j.url }],
      skillsDetected: detectSkills(`${j.title} ${j.summary ?? ""}`, skills),
      query,
      postedNote: j.posted ?? undefined,
      payNote: j.pay ?? undefined,
      source: { name: "Web search", api: "gemini-search", fetchedAt, url: j.url },
    };
    await db.set(Collections.opportunities, id, opp);
    out.push(opp);
  }
  if (out.length) await db.set(Collections.searchCache, hashUrl(`jobs:${query}`), { query, fetchedAt, ids: out.map((o) => o.id) });
  return out;
}

export function startJobSearch(query: string, uid: string): { id: string } & Status {
  const id = hashUrl(`jobs:${query.trim().toLowerCase()}`);
  const current = searches.get(id);
  if (current?.status === "running") return { id, ...current };
  const status: Status = { status: "running", query, startedAt: nowIso() };
  searches.set(id, status);
  void (async () => {
    let results: Opportunity[] = [];
    let source = "Google Jobs";
    let lastError = "";
    if (env.scrapingdogConfigured) {
      try {
        const r = await searchOpportunities(query, uid);
        results = r.results;
        status.fromCache = r.fromCache;
      } catch (e) {
        lastError = (e as Error).message;
        console.warn(`[jobs] Google Jobs failed for "${query}": ${lastError}`);
      }
    }
    if (!results.length && env.webSearchConfigured) {
      try {
        results = await geminiJobs(query);
        source = "Web search";
      } catch (e) {
        lastError = (e as Error).message;
      }
    }
    Object.assign(status, {
      status: results.length || !lastError ? "done" : "failed",
      finishedAt: nowIso(),
      source,
      results,
      error: results.length ? undefined : lastError || undefined,
    });
    setTimeout(() => searches.delete(id), 10 * 60_000);
  })();
  return { id, ...status };
}

export function jobSearchStatus(id: string) {
  return searches.get(id) ?? null;
}

/** Fresh cached results for a query, if any (no network). */
export async function cachedJobSearch(query: string) {
  const cached = await db.get<{ fetchedAt: string; ids: string[] }>(Collections.searchCache, hashUrl(`jobs:${query}`));
  if (!cached || Date.now() - Date.parse(cached.fetchedAt) > env.JOB_SEARCH_CACHE_HOURS * 3600_000) return null;
  const rows = (await Promise.all(cached.ids.map((id) => db.get<Opportunity>(Collections.opportunities, id)))).filter(Boolean) as Opportunity[];
  return { fetchedAt: cached.fetchedAt, results: rows };
}
