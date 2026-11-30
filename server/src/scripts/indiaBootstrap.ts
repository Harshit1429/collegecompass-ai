/**
 * Fills CollegeCompass with real colleges across India using your Scrapingdog credits.
 *
 *   npm run india:bootstrap                 → shows the plan for the "quick" wave (no credits spent)
 *   npm run india:bootstrap -- --yes        → runs it
 *   npm run india:bootstrap -- --wave=1 --yes
 *
 * Waves:
 *   quick  BCA + BTech CSE in 8 metro cities                      (~350 credits, ~15–30 min at concurrency 1)
 *   1      BCA + BTech CSE, main city of every state/UT           (~1,400 credits)
 *   2      BCA, BTech CSE, BBA, BCom in all major cities          (~10,000 credits)
 *   3      MCA, MBA, BSc CS, BSc Data Science in all major cities  (~10,000 credits)
 *
 * Safe to stop with Ctrl+C: the campaign is paused and re-running the same wave resumes it.
 * With the local JSON store, stop `npm run dev` first (one process per data file).
 */
import { Collections, db } from "../db";
import { LocalStore } from "../db/localStore";
import { env } from "../config/env";
import { createCampaign, estimate, pauseCampaign, startCampaign, type Campaign, type CampaignInput } from "../services/campaigns";
import { getCreditSummary } from "../services/scrapingdog/client";
import { INDIA, METRO_CITIES } from "../seed/india";

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}`));
const wave = arg("wave")?.split("=")[1] ?? "quick";

const metros = INDIA.flatMap((s) => s.cities.filter((c) => METRO_CITIES.includes(c)).map((city) => ({ city, state: s.state })));
const capitals = INDIA.map((s) => ({ city: s.cities.includes(s.capital) ? s.capital : s.cities[0], state: s.state }));
const allCities = INDIA.flatMap((s) => s.cities.map((city) => ({ city, state: s.state })));
const jobs = ["software developer intern", "fresher software engineer"];

const WAVES: Record<string, CampaignInput> = {
  quick: { name: "Bootstrap: metro cities", programmes: ["BCA", "BTech CSE"], locations: metros, searchPages: 1, pagesPerCollege: 1, scrapeColleges: true, autoApplyOfficial: true, jobRoles: jobs, creditBudget: 600 },
  "1": { name: "Wave 1: every state", programmes: ["BCA", "BTech CSE"], locations: capitals, searchPages: 1, pagesPerCollege: 2, scrapeColleges: true, autoApplyOfficial: true, jobRoles: jobs, creditBudget: 2500 },
  "2": { name: "Wave 2: major cities, UG", programmes: ["BCA", "BTech CSE", "BBA", "BCom"], locations: allCities, searchPages: 1, pagesPerCollege: 2, scrapeColleges: true, autoApplyOfficial: true, jobRoles: ["data analyst intern"], creditBudget: 12000 },
  "3": { name: "Wave 3: major cities, PG and BSc", programmes: ["MCA", "MBA", "BSc Computer Science", "BSc Data Science"], locations: allCities, searchPages: 1, pagesPerCollege: 2, scrapeColleges: true, autoApplyOfficial: true, jobRoles: [], creditBudget: 12000 },
};

async function main() {
  const input = WAVES[wave];
  if (!input) return console.log(`Unknown wave "${wave}". Use quick, 1, 2 or 3.`);
  const est = estimate(input);
  const credits = await getCreditSummary();
  console.log(`\n${input.name}`);
  console.log(`  ${input.programmes.join(", ")} in ${input.locations.length} cities`);
  console.log(`  About ${est.credits.toLocaleString("en-IN")} credits (budget ${input.creditBudget.toLocaleString("en-IN")}). Used so far ${credits.used.toLocaleString("en-IN")}/${credits.cap.toLocaleString("en-IN")}.`);
  console.log(`  Concurrency ${env.SCRAPINGDOG_CONCURRENCY}. Extraction: ${env.aiExtractPages ? `AI (${env.aiProvider}) with rule fallback` : "rule-based (free)"}.`);
  if (!env.scrapingdogConfigured) return console.log("\nSCRAPINGDOG_API_KEY is not set in server/.env.");
  if (!arg("yes")) return console.log("\nPlan only. Add --yes to run it.");

  const existing = (await db.list<Campaign>(Collections.campaigns)).find((c) => c.name === input.name && c.status !== "done");
  const campaign = existing ?? (await createCampaign(input, "cli"));
  console.log(existing ? `\nResuming "${campaign.name}"…` : `\nStarting "${campaign.name}"…`);
  await startCampaign(campaign.id);

  let stopping = false;
  process.on("SIGINT", async () => {
    if (stopping) process.exit(1);
    stopping = true;
    console.log("\nPausing… (run the same command again to resume)");
    await pauseCampaign(campaign.id);
    if (db instanceof LocalStore) db.flush();
    process.exit(0);
  });

  let lastLog = 0;
  for (;;) {
    await new Promise((r) => setTimeout(r, 3000));
    const c = (await db.get<Campaign>(Collections.campaigns, campaign.id))!;
    const total = c.logCount ?? c.log.length;
    const fresh = Math.min(total - lastLog, c.log.length);
    for (const l of c.log.slice(c.log.length - fresh)) console.log(`  ${l.msg}`);
    lastLog = total;
    const s = c.stats;
    process.stdout.write(`  [${c.cursor.phase}] searches ${s.searches}, colleges ${s.collegesFound} new / ${s.collegesScraped} scraped, facts ${s.factsApplied}, jobs ${s.jobsFound}, credits ${c.creditsSpent}\n`);
    if (c.status !== "running") {
      console.log(`\nStatus: ${c.status}.${c.error ? ` ${c.error}` : ""}`);
      break;
    }
  }
}

main()
  .catch((e) => console.error(e))
  .finally(() => {
    if (db instanceof LocalStore) db.flush();
    setTimeout(() => process.exit(0), 200);
  });
