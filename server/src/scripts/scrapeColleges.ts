/**
 * One-command official-page collection for every college with a website.
 *
 *   npm run scrape:colleges                 → dry run: shows the plan and worst-case credits
 *   npm run scrape:colleges -- --yes        → spends credits (cap still enforced)
 *   options: --college=<id>  --pages=2  --dynamic
 *
 * Results go to the admin review queue (Admin → Scraping). Nothing is shown to students until applied.
 * With the local JSON store, stop `npm run dev` first (two processes must not write the same file),
 * or use the "Discover and scrape" button in Admin → Scraping instead.
 */
import { Collections, db } from "../db";
import { LocalStore } from "../db/localStore";
import { env } from "../config/env";
import { getCreditSummary } from "../services/scrapingdog/client";
import { discoverAndScrape } from "../services/scrapingdog/pipeline";
import type { College } from "../types/domain";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}`));
const val = (name: string, d: string) => arg(name)?.split("=")[1] ?? d;

async function main() {
  const pages = Number(val("pages", "2"));
  const dynamic = !!arg("dynamic");
  const only = arg("college") ? val("college", "") : null;
  const colleges = (await db.list<College>(Collections.colleges)).filter((c) => (!only || c.id === only));
  const withSite = colleges.filter((c) => c.website);
  const perPage = dynamic ? 5 : 1;
  const worst = withSite.length * (1 + pages) * perPage;
  const credits = await getCreditSummary();

  console.log(`\nColleges with an official website: ${withSite.length}/${colleges.length}`);
  for (const c of colleges) console.log(`  ${c.website ? "✓" : "✗"} ${c.name}${c.website ? `  ${c.website}` : "  (no website — set it in Admin → Colleges)"}`);
  console.log(`\nPlan: homepage + up to ${pages} linked page(s) each, ${dynamic ? "JS rendering (5 credits/page)" : "static (1 credit/page)"}.`);
  console.log(`Worst case ${worst} credits. Used ${credits.used}/${credits.cap}. Cached pages cost 0.`);
  if (!env.scrapingdogConfigured) return console.log("\nSCRAPINGDOG_API_KEY is not set — nothing to do.");
  if (!env.aiExtractPages) console.log("Note: pages are read with free rule-based extraction. Set AI_EXTRACT_PAGES=true to also read them with AI.");
  if (!arg("yes")) return console.log("\nDry run. Re-run with --yes to fetch.");

  for (const c of withSite) {
    try {
      const r = await discoverAndScrape(c.id, { uid: "cli", maxPages: pages, dynamic });
      console.log(`\n${c.name}: ${r.creditsSpent} credits`);
      for (const s of r.steps) console.log(`  ${s.status === "ok" ? "✓" : "✗"} ${s.url}${s.fromCache ? " (cache)" : ""}${s.facts !== undefined ? ` — ${s.facts} facts` : ""}${s.error ? ` — ${s.error}` : ""}`);
    } catch (e) {
      console.log(`\n${c.name}: stopped — ${(e as Error).message}`);
      if ((e as { code?: string }).code === "credit_cap_reached") break;
    }
  }
  console.log("\nDone. Review results in Admin → Scraping.");
}

main()
  .catch((e) => console.error(e))
  .finally(() => {
    if (db instanceof LocalStore) db.flush();
    setTimeout(() => process.exit(0), 100);
  });
