import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pause, Play } from "lucide-react";
import { get, post } from "@/lib/api";
import { cx, relative } from "@/lib/format";
import { Button, EmptyState, ErrorNote, Field, Input, LoadingRows, PageHeader, Panel, PanelTitle, Progress, Select, TagInput, Toggle } from "@/components/ui";
import { useHealth } from "@/components/brand";
import { AdminOnly, Gauge } from "./shared";

interface StateInfo { state: string; capital: string; cities: string[] }
interface Campaign {
  id: string; name: string; programmes: string[]; locations: { city: string; state: string }[]; searchPages: number; pagesPerCollege: number;
  scrapeColleges: boolean; autoApplyOfficial: boolean; jobRoles: string[]; creditBudget: number;
  status: "draft" | "running" | "paused" | "done" | "stopped-budget" | "failed"; creditsSpent: number;
  cursor: { phase: string; index: number };
  stats: { searches: number; collegesFound: number; collegesExisting: number; collegesScraped: number; scrapeFailures: number; factsApplied: number; jobQueries: number; jobsFound: number };
  log: { at: string; msg: string }[]; error?: string; createdAt: string; updatedAt: string;
}
interface Estimate { searches: number; expectedColleges: number; scrapeCredits: number; jobQueries: number; credits: number; note: string }

const STATUS: Record<Campaign["status"], { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "chip-neutral" },
  running: { label: "Running", cls: "chip-brand" },
  paused: { label: "Paused", cls: "chip-gold" },
  done: { label: "Finished", cls: "chip-forest" },
  "stopped-budget": { label: "Budget reached", cls: "chip-gold" },
  failed: { label: "Stopped", cls: "chip-rust" },
};

export default function AdminCampaigns() {
  return <AdminOnly><Inner /></AdminOnly>;
}

function Inner() {
  const qc = useQueryClient();
  const health = useHealth();
  const presets = useQuery({ queryKey: ["campaign-presets"], queryFn: () => get<{ states: StateInfo[]; programmes: string[] }>("/admin/campaigns/presets") });
  const campaigns = useQuery({
    queryKey: ["campaigns"],
    queryFn: () => get<{ results: Campaign[] }>("/admin/campaigns"),
    refetchInterval: (q) => (q.state.data?.results.some((c) => c.status === "running") ? 2500 : false),
  });
  const states = presets.data?.states ?? [];

  const [name, setName] = useState("India BCA and BTech, wave 1");
  const [programmes, setProgrammes] = useState<string[]>(["BCA", "BTech CSE"]);
  const [scope, setScope] = useState<"capitals" | "all-cities" | "custom">("capitals");
  const [pickedStates, setPickedStates] = useState<string[]>([]);
  const [customCities, setCustomCities] = useState<string[]>([]);
  const [customState, setCustomState] = useState("");
  const [searchPages, setSearchPages] = useState(1);
  const [pagesPerCollege, setPagesPerCollege] = useState(2);
  const [scrape, setScrape] = useState(true);
  const [autoApply, setAutoApply] = useState(true);
  const [jobRoles, setJobRoles] = useState<string[]>(["software developer intern", "fresher software engineer"]);
  const [budget, setBudget] = useState(15000);

  useEffect(() => {
    if (states.length && !pickedStates.length) setPickedStates(states.map((s) => s.state));
  }, [states]); // eslint-disable-line react-hooks/exhaustive-deps

  const locations = useMemo(() => {
    if (scope === "custom") return customCities.map((city) => ({ city, state: customState }));
    return states
      .filter((s) => pickedStates.includes(s.state))
      .flatMap((s) => (scope === "capitals" ? [s.cities.includes(s.capital) ? s.capital : s.cities[0]] : s.cities).map((city) => ({ city, state: s.state })));
  }, [scope, states, pickedStates, customCities, customState]);

  const body = { name, programmes, locations, searchPages, pagesPerCollege, scrapeColleges: scrape, autoApplyOfficial: autoApply, jobRoles, creditBudget: budget };
  const est = useQuery({
    queryKey: ["campaign-estimate", JSON.stringify(body)],
    queryFn: () => post<Estimate>("/admin/campaigns/estimate", body),
    enabled: programmes.length > 0 && locations.length > 0,
  });
  const create = useMutation({
    mutationFn: async (start: boolean) => {
      const c = await post<Campaign>("/admin/campaigns", body);
      if (start) await post(`/admin/campaigns/${c.id}/start`);
      return c;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }),
  });
  const credits = health.data?.credits;
  const left = credits ? credits.cap - credits.used : 0;

  return (
    <div>
      <PageHeader title="India-wide campaigns" lead="Find official college websites across India with Google Search, scrape their fee, admission and placement pages, and collect internships, all within a credit budget you set." />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Panel>
          <PanelTitle sub="Nothing is shown to students until a fact with a verbatim quote from an official page has been applied.">New campaign</PanelTitle>
          <div className="space-y-5">
            <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <div>
              <p className="label">Programmes</p>
              <div className="flex flex-wrap gap-1.5">
                {(presets.data?.programmes ?? []).map((p) => (
                  <button key={p} type="button" aria-pressed={programmes.includes(p)} onClick={() => setProgrammes((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]))}
                    className={cx("rounded-full border px-3 py-1.5 text-[13px] font-semibold", programmes.includes(p) ? "border-brand bg-brand text-white" : "border-stone bg-white text-ink hover:border-brand-300")}>{p}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="label">Where</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {([["capitals", "One main city per state"], ["all-cities", "All major cities"], ["custom", "Specific cities"]] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => setScope(v)} aria-pressed={scope === v}
                    className={cx("rounded-xl border px-3 py-2.5 text-left text-sm font-semibold", scope === v ? "border-brand bg-brand-50 text-brand-700" : "border-stone bg-white text-ink")}>{l}</button>
                ))}
              </div>
              {scope !== "custom" ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-brand-700">{pickedStates.length} of {states.length} states and territories selected</summary>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button type="button" className="chip-neutral" onClick={() => setPickedStates(states.map((s) => s.state))}>All</button>
                    <button type="button" className="chip-neutral" onClick={() => setPickedStates([])}>None</button>
                    {states.map((s) => (
                      <button key={s.state} type="button" onClick={() => setPickedStates((x) => (x.includes(s.state) ? x.filter((y) => y !== s.state) : [...x, s.state]))}
                        className={pickedStates.includes(s.state) ? "chip-brand" : "chip-neutral"}>{s.state}</button>
                    ))}
                  </div>
                </details>
              ) : (
                <div className="mt-3 grid gap-3 sm:grid-cols-[200px_1fr]">
                  <Select value={customState} onChange={(e) => setCustomState(e.target.value)} aria-label="State"><option value="">State</option>{states.map((s) => <option key={s.state}>{s.state}</option>)}</Select>
                  <TagInput value={customCities} onChange={setCustomCities} placeholder="Type a city and press Enter" suggestions={states.find((s) => s.state === customState)?.cities ?? []} />
                </div>
              )}
              <p className="hint">{locations.length} locations: {locations.slice(0, 8).map((l) => l.city).join(", ")}{locations.length > 8 ? "…" : ""}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Search pages per city" hint="Each page = up to 10 results, 5 credits"><Select value={searchPages} onChange={(e) => setSearchPages(Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n}>{n}</option>)}</Select></Field>
              <Field label="Pages per college" hint="Plus the homepage, 1 credit each"><Select value={pagesPerCollege} onChange={(e) => setPagesPerCollege(Number(e.target.value))}>{[0, 1, 2, 3].map((n) => <option key={n}>{n}</option>)}</Select></Field>
              <Field label="Credit budget" hint={credits ? `${left.toLocaleString("en-IN")} left under the cap` : undefined}><Input type="number" min={10} step={500} value={budget} onChange={(e) => setBudget(Number(e.target.value) || 10)} /></Field>
            </div>
            <Field label="Job searches per city (optional)"><TagInput value={jobRoles} onChange={setJobRoles} placeholder="e.g. data analyst intern" suggestions={["software developer intern", "fresher software engineer", "data analyst intern", "web developer fresher", "flutter developer intern"]} /></Field>
            <div className="flex flex-wrap gap-6">
              <Toggle checked={scrape} onChange={setScrape} label="Scrape each college's pages" />
              <Toggle checked={autoApply} onChange={setAutoApply} label="Auto-apply facts from official pages" />
            </div>
            {est.data && (
              <div className={cx("rounded-xl p-4 text-sm", est.data.credits > budget ? "bg-warn-50 text-warn" : "bg-brand-50 text-ink")}>
                <p className="font-bold">About {est.data.credits.toLocaleString("en-IN")} credits</p>
                <p className="mt-1 text-xs">
                  {est.data.searches} searches, about {est.data.expectedColleges} new colleges ({est.data.scrapeCredits.toLocaleString("en-IN")} scraping credits), {est.data.jobQueries} job searches. {est.data.credits > budget ? "The campaign will stop when it reaches your budget; you can resume with a higher one later." : est.data.note}
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => create.mutate(true)} loading={create.isPending} disabled={!programmes.length || !locations.length}>Create and start</Button>
              <Button variant="outline" onClick={() => create.mutate(false)} disabled={!programmes.length || !locations.length}>Save as draft</Button>
            </div>
            <ErrorNote error={create.error} />
          </div>
        </Panel>
        <div className="space-y-6">
          <Panel>
            <PanelTitle>Credits</PanelTitle>
            {credits && <Gauge used={credits.used} cap={credits.cap} />}
            {!credits?.configured && <p className="mt-3 text-sm text-warn">Set SCRAPINGDOG_API_KEY on the server to run campaigns.</p>}
            <p className="mt-3 text-xs text-slate">Raise SCRAPINGDOG_CREDIT_CAP to match your plan (e.g. 48000 for 50,000 credits) and SCRAPINGDOG_CONCURRENCY to your plan's parallel limit.</p>
          </Panel>
          <Panel>
            <PanelTitle>How a campaign works</PanelTitle>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-ink">
              <li>Google searches for each programme and city find official college websites. Portals like Shiksha and Collegedunia are excluded.</li>
              <li>Each new college's homepage and best fee, admission and placement pages are fetched once and saved.</li>
              <li>Facts are read with free rule-based extraction (or Scrapingdog AI when AI_EXTRACT_PAGES=true), each with a verbatim quote. Implausible numbers are dropped automatically.</li>
              <li>With auto-apply on, facts from official pages go live as "unverified"; the college becomes visible to students.</li>
              <li>Progress is saved after every step. Pause any time; a server restart pauses running campaigns.</li>
            </ol>
          </Panel>
        </div>
      </div>

      <h2 className="mb-4 mt-10 text-xl">Campaigns</h2>
      {campaigns.isLoading && <LoadingRows />}
      {campaigns.data?.results.length === 0 && <EmptyState title="No campaigns yet" body="Start with one state and a small budget to check results, then scale up." />}
      <div className="space-y-4">{campaigns.data?.results.map((c) => <CampaignCard key={c.id} c={c} />)}</div>
    </div>
  );
}

function CampaignCard({ c }: { c: Campaign }) {
  const qc = useQueryClient();
  const act = useMutation({ mutationFn: (a: "start" | "pause") => post(`/admin/campaigns/${c.id}/${a}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["campaigns"] }) });
  const totalSearches = c.programmes.length * c.locations.length * c.searchPages;
  const S = STATUS[c.status];
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><h3 className="text-base">{c.name}</h3><span className={S.cls}>{S.label}</span></div>
          <p className="mt-0.5 text-xs text-slate">{c.programmes.join(", ")} in {c.locations.length} locations. Updated {relative(c.updatedAt)}.</p>
        </div>
        <div className="flex gap-2">
          {c.status === "running" ? (
            <Button size="sm" variant="outline" onClick={() => act.mutate("pause")} loading={act.isPending}><Pause className="h-3.5 w-3.5" /> Pause</Button>
          ) : c.status !== "done" ? (
            <Button size="sm" onClick={() => act.mutate("start")} loading={act.isPending}><Play className="h-3.5 w-3.5" /> {c.status === "draft" ? "Start" : "Resume"}</Button>
          ) : null}
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Progress label="Searches" value={c.stats.searches} max={totalSearches} />
        <Progress label="Colleges scraped" value={c.stats.collegesScraped} max={Math.max(c.stats.collegesFound, 1)} tone="teal" />
        <Progress label="Credits used" value={c.creditsSpent} max={c.creditBudget} tone="gold" />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
        {[["New colleges", c.stats.collegesFound], ["Already known", c.stats.collegesExisting], ["Facts applied", c.stats.factsApplied], ["Job listings", c.stats.jobsFound], ["Failures", c.stats.scrapeFailures]].map(([k, v]) => (
          <div key={k as string} className="rounded-xl bg-stone-50 px-3 py-2"><dt className="text-2xs text-slate">{k}</dt><dd className="num text-lg font-bold text-ink">{(v as number).toLocaleString("en-IN")}</dd></div>
        ))}
      </dl>
      <ErrorNote error={act.error} className="mt-3" />
      {c.error && <p className="mt-3 text-sm text-danger">{c.error}</p>}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-brand-700">Activity log</summary>
        <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl bg-stone-50 p-3 text-xs">
          {[...c.log].reverse().map((l, i) => <li key={i}><span className="text-slate">{relative(l.at)}</span> {l.msg}</li>)}
        </ul>
      </details>
    </Panel>
  );
}
