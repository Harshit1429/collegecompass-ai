import { z } from "zod";
import { Collections, db } from "../db";
import { env } from "../config/env";
import { HttpError, nowIso } from "../lib/http";
import { discoverColleges } from "./scrapingdog/discovery";
import { bulkApply, discoverAndScrape, searchOpportunities } from "./scrapingdog/pipeline";
import { getCreditSummary } from "./scrapingdog/client";
import { INDIA } from "../seed/india";
import type { College } from "../types/domain";

/**
 * India-wide data campaigns. A campaign runs in three resumable phases:
 *   1. search  – Google Search per (programme × city) to find official college websites (5 credits each)
 *   2. scrape  – homepage + top fee/admission/placement pages for each new college (1 credit per page)
 *   3. jobs    – Google Jobs per (role × city) for internships and fresher roles (5 credits each)
 * Progress is saved after every task, so a paused or interrupted campaign continues where it stopped.
 * Each campaign has its own credit budget on top of the global SCRAPINGDOG_CREDIT_CAP.
 */

export const campaignInput = z.object({
  name: z.string().min(3).max(100),
  programmes: z.array(z.string()).min(1).max(9),
  locations: z.array(z.object({ city: z.string().min(2).max(60), state: z.string().min(2).max(60) })).min(1).max(400),
  searchPages: z.number().int().min(1).max(3).default(1),
  pagesPerCollege: z.number().int().min(0).max(3).default(2),
  scrapeColleges: z.boolean().default(true),
  autoApplyOfficial: z.boolean().default(true),
  jobRoles: z.array(z.string().min(2).max(60)).max(10).default([]),
  creditBudget: z.number().int().min(10).max(1_000_000),
});
export type CampaignInput = z.infer<typeof campaignInput>;

export interface Campaign extends CampaignInput {
  id: string;
  status: "draft" | "running" | "paused" | "done" | "stopped-budget" | "failed";
  creditsSpent: number;
  cursor: { phase: "search" | "scrape" | "jobs" | "done"; index: number };
  stats: { searches: number; collegesFound: number; collegesExisting: number; collegesScraped: number; scrapeFailures: number; factsApplied: number; jobQueries: number; jobsFound: number };
  log: { at: string; msg: string }[];
  logCount?: number;
  error?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** Scrapingdog credits per scraped page: 1 to fetch, plus the AI call when pages are read with Scrapingdog AI. */
const perPageCredits = () => 1 + (env.aiExtractPages && env.aiProvider === "scrapingdog" ? env.SCRAPINGDOG_AI_CREDITS : 0);

export function estimate(input: CampaignInput) {
  const searches = input.programmes.length * input.locations.length * input.searchPages;
  const expectedColleges = Math.round(searches * 4); // ~4 new official sites per search page after filtering and de-duplication
  const scrape = input.scrapeColleges ? expectedColleges * (1 + input.pagesPerCollege) * perPageCredits() : 0;
  const jobs = input.jobRoles.length * new Set(input.locations.map((l) => l.city)).size;
  const credits = searches * 5 + scrape + jobs * 5;
  return { searches, expectedColleges, scrapeCredits: scrape, jobQueries: jobs, credits, note: `Estimate. Actual college counts depend on search results; cached pages cost nothing.${perPageCredits() > 1 ? ` Includes ${env.SCRAPINGDOG_AI_CREDITS} AI credits per page (AI_EXTRACT_PAGES=true).` : " Pages are read with free rule-based extraction."}` };
}

const searchTasks = (c: CampaignInput) => c.programmes.flatMap((p) => c.locations.flatMap((l) => Array.from({ length: c.searchPages }, (_, page) => ({ programme: p, ...l, page }))));
const jobTasks = (c: CampaignInput) => {
  const cities = [...new Map(c.locations.map((l) => [l.city, l])).values()];
  return c.jobRoles.flatMap((role) => cities.map((l) => `${role} ${l.city}`));
};

const running = new Map<string, boolean>();

async function save(c: Campaign, msg?: string) {
  if (msg) {
    c.log = [...c.log, { at: nowIso(), msg }].slice(-80);
    c.logCount = (c.logCount ?? 0) + 1;
  }
  c.updatedAt = nowIso();
  await db.set(Collections.campaigns, c.id, c);
}

export async function createCampaign(input: CampaignInput, uid: string) {
  const now = nowIso();
  const c: Omit<Campaign, "id"> = {
    ...input,
    status: "draft",
    creditsSpent: 0,
    cursor: { phase: "search", index: 0 },
    stats: { searches: 0, collegesFound: 0, collegesExisting: 0, collegesScraped: 0, scrapeFailures: 0, factsApplied: 0, jobQueries: 0, jobsFound: 0 },
    log: [{ at: now, msg: `Created. Estimated ${estimate(input).credits} credits.` }],
    createdBy: uid,
    createdAt: now,
    updatedAt: now,
  };
  const id = await db.add(Collections.campaigns, c);
  return { id, ...c } as Campaign;
}

export async function startCampaign(id: string) {
  if (!env.scrapingdogConfigured) throw new HttpError(503, "Scrapingdog is not configured. Set SCRAPINGDOG_API_KEY.", "not_configured");
  const c = await db.get<Campaign>(Collections.campaigns, id);
  if (!c) throw new HttpError(404, "Campaign not found");
  if (running.get(id)) return c;
  c.status = "running";
  await save(c, "Started.");
  running.set(id, true);
  void loop(id).finally(() => running.delete(id));
  return c;
}

export async function pauseCampaign(id: string) {
  const c = await db.get<Campaign>(Collections.campaigns, id);
  if (!c) throw new HttpError(404, "Campaign not found");
  running.set(id, false);
  if (c.status === "running") {
    c.status = "paused";
    await save(c, "Paused by admin.");
  }
  return c;
}

/** On boot, a campaign left "running" by a restart is marked paused so it never spends credits unattended. */
export async function recoverCampaigns() {
  const rows = await db.list<Campaign>(Collections.campaigns, { where: [["status", "==", "running"]] });
  for (const c of rows) {
    c.status = "paused";
    await save(c, "Server restarted. Resume to continue.");
  }
}

async function loop(id: string) {
  const uid = "campaign";
  let c = (await db.get<Campaign>(Collections.campaigns, id))!;
  const spentAt = async (fn: () => Promise<void>) => {
    const before = (await getCreditSummary()).used;
    await fn();
    const after = (await getCreditSummary()).used;
    c.creditsSpent += after - before;
  };
  const stillRunning = () => running.get(id) === true;
  const budgetLeft = (need: number) => c.creditsSpent + need <= c.creditBudget;

  try {
    // Phase 1: discover official websites
    const searches = searchTasks(c);
    while (c.cursor.phase === "search" && c.cursor.index < searches.length) {
      if (!stillRunning()) return;
      if (!budgetLeft(5)) return finish("stopped-budget", "Campaign credit budget reached during search.");
      const t = searches[c.cursor.index];
      try {
        await spentAt(async () => {
          const r = await discoverColleges({ programme: t.programme, city: t.city, state: t.state, page: t.page, uid, campaignId: id });
          c.stats.searches++;
          c.stats.collegesFound += r.created.length;
          c.stats.collegesExisting += r.existing.length;
          await save(c, `${t.programme} in ${t.city}: ${r.created.length} new, ${r.existing.length} known, ${r.rejected.length} skipped.`);
        });
      } catch (e) {
        if (await fatal(e)) return;
        await save(c, `Search failed for ${t.programme} in ${t.city}: ${(e as Error).message}`);
      }
      c.cursor.index++;
      await save(c);
    }
    if (c.cursor.phase === "search") c.cursor = { phase: c.scrapeColleges ? "scrape" : "jobs", index: 0 };

    // Phase 2: scrape each college discovered by this campaign that hasn't been scraped yet
    while (c.cursor.phase === "scrape") {
      if (!stillRunning()) return;
      const pending = (await db.list<College>(Collections.colleges, { where: [["discovery.campaignId", "==", id]] })).filter((x) => !x.scrapedAt && x.website);
      if (!pending.length) break;
      const batch = pending.slice(0, Math.max(1, env.SCRAPINGDOG_CONCURRENCY));
      const need = batch.length * (1 + c.pagesPerCollege) * perPageCredits();
      if (!budgetLeft(need)) return finish("stopped-budget", "Campaign credit budget reached during scraping.");
      await spentAt(async () => {
        await Promise.all(
          batch.map(async (col) => {
            try {
              const r = await discoverAndScrape(col.id, { uid, maxPages: c.pagesPerCollege });
              c.stats.collegesScraped++;
              await db.update(Collections.colleges, col.id, { scrapedAt: nowIso() });
              c.log = [...c.log, { at: nowIso(), msg: `Scraped ${col.name}: ${r.steps.filter((s) => s.status === "ok").length} pages.` }].slice(-80);
            } catch (e) {
              c.stats.scrapeFailures++;
              await db.update(Collections.colleges, col.id, { scrapedAt: nowIso() }); // don't retry forever
              c.log = [...c.log, { at: nowIso(), msg: `Could not scrape ${col.name}: ${(e as Error).message}` }].slice(-80);
              if (await fatal(e)) throw e;
            }
          }),
        );
      });
      if (c.autoApplyOfficial) {
        const r = await bulkApply({ uid, officialOnly: true, campaignId: id, limit: 200 });
        c.stats.factsApplied += r.factsApplied;
      }
      await save(c);
    }
    if (c.cursor.phase === "scrape") c.cursor = { phase: "jobs", index: 0 };

    // Phase 3: internships and fresher jobs per city
    const jobs = jobTasks(c);
    while (c.cursor.phase === "jobs" && c.cursor.index < jobs.length) {
      if (!stillRunning()) return;
      if (!budgetLeft(5)) return finish("stopped-budget", "Campaign credit budget reached during job search.");
      const q = jobs[c.cursor.index];
      try {
        await spentAt(async () => {
          const r = await searchOpportunities(q, uid);
          c.stats.jobQueries++;
          c.stats.jobsFound += r.results.length;
          await save(c, `Jobs "${q}": ${r.results.length} listings${r.fromCache ? " (cache)" : ""}.`);
        });
      } catch (e) {
        if (await fatal(e)) return;
        await save(c, `Job search failed for "${q}": ${(e as Error).message}`);
      }
      c.cursor.index++;
      await save(c);
    }
    c.cursor = { phase: "done", index: 0 };
    await finish("done", `Finished. ${c.stats.collegesFound} colleges found, ${c.stats.collegesScraped} scraped, ${c.stats.factsApplied} facts applied, ${c.stats.jobsFound} job listings.`);
  } catch (e) {
    c.error = (e as Error).message;
    await finish("failed", `Stopped: ${(e as Error).message}`);
  }

  async function finish(status: Campaign["status"], msg: string) {
    c.status = status;
    running.delete(id);
    await save(c, msg);
  }
  /** Errors that make continuing pointless (no credits, bad key) stop the campaign. */
  async function fatal(e: unknown) {
    const code = (e as { code?: string }).code;
    if (code && ["credit_cap_reached", "scrapingdog_quota", "scrapingdog_auth", "not_configured"].includes(code)) {
      c.error = (e as Error).message;
      await finish(code === "credit_cap_reached" || code === "scrapingdog_quota" ? "stopped-budget" : "failed", `Stopped: ${(e as Error).message}`);
      return true;
    }
    return false;
  }
}

export function presets() {
  return {
    states: INDIA.map((s) => ({ state: s.state, capital: s.capital, cities: s.cities })),
  };
}
