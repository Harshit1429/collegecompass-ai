import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "@/lib/api";
import { relative } from "@/lib/format";
import type { CollegeSummary } from "@/lib/types";
import { Button, EmptyState, ErrorNote, Field, Input, PageHeader, Panel, PanelTitle, Select, Toggle } from "@/components/ui";
import { useHealth } from "@/components/brand";
import { AdminOnly, Gauge } from "./shared";
import { CollegePicker } from "@/components/CollegePicker";

interface ExtractedFact { field: string; programme?: string | null; numericValue: number | null; textValue: string | null; evidenceQuote: string; reportingPeriod: string | null; scopeNote: string | null }
interface Review { id: string; collegeId: string; url: string; sourceCategory: string; status: string; createdAt: string; result: { pageAbout: string; isOfficialCollegeSite: boolean; facts: ExtractedFact[]; usefulLinks: { url: string; why: string }[] } | null }
interface RunResult { reviewId: string; fromCache: boolean; creditsSpent: number; sourceCategory: string; evidence: { title: string; bytes: number; tableCount: number; preview: string }; result: Review["result"]; aiNote: string | null }

export default function AdminScraping() {
  return <AdminOnly><Inner /></AdminOnly>;
}

function Inner() {
  const qc = useQueryClient();
  const health = useHealth();
  const colleges = useQuery({ queryKey: ["admin-colleges", "scraping"], queryFn: () => get<{ results: CollegeSummary[] }>("/admin/colleges", { pageSize: 200 }) });
  const [picked, setPicked] = useState<{ id: string; name: string; website?: string } | null>(null);
  const reviews = useQuery({ queryKey: ["reviews"], queryFn: () => get<{ results: Review[] }>("/admin/reviews") });
  const [form, setForm] = useState({ collegeId: "", url: "", dynamic: false, force: false });
  const [jobQuery, setJobQuery] = useState("software developer intern Bengaluru");
  const run = useMutation({ mutationFn: () => post<RunResult>("/admin/scrape/college", form), onSuccess: () => { qc.invalidateQueries({ queryKey: ["reviews"] }); qc.invalidateQueries({ queryKey: ["health"] }); } });
  const jobs = useMutation({ mutationFn: () => post<{ fromCache: boolean; creditsSpent: number; results: unknown[] }>("/admin/scrape/jobs", { query: jobQuery }), onSuccess: () => qc.invalidateQueries({ queryKey: ["health"] }) });
  const college = picked;
  const credits = health.data?.credits;
  const pending = reviews.data?.results.filter((r) => r.status === "pending") ?? [];
  const name = (id: string) => colleges.data?.results.find((c) => c.id === id)?.name ?? id.replace(/-/g, " ");
  const bulk = useMutation({ mutationFn: () => post<{ reviewsApplied: number; factsApplied: number; factsSkipped: number }>("/admin/reviews/bulk-apply", { officialOnly: true }), onSuccess: () => qc.invalidateQueries() });

  return (
    <div>
      <PageHeader title="Scraping" lead="Fetch public pages through Scrapingdog, extract facts with rules or Scrapingdog AI, and review every value before it reaches students." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel>
          <PanelTitle sub="Pages are cached after the first fetch. Re-running extraction on a cached page costs no credits.">Extract college data</PanelTitle>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run.mutate(); }}>
            <Field label="College" hint={picked ? `Selected: ${picked.name}` : undefined}>
              <CollegePicker admin placeholder="Search any college, including hidden ones" onPick={(c) => { setPicked(c); setForm({ ...form, collegeId: c.id, url: c.website ?? "" }); }} />
            </Field>
            <Field label="Page URL" hint={college?.website ? `Official site: ${college.website}. Fee and placement pages work best.` : "Prefer the college's official fee or admissions page."}>
              <Input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://…/fee-structure" />
            </Field>
            <div className="flex flex-wrap gap-6">
              <Toggle checked={form.dynamic} onChange={(v) => setForm({ ...form, dynamic: v })} label="Render JavaScript (5 credits)" />
              <Toggle checked={form.force} onChange={(v) => setForm({ ...form, force: v })} label="Ignore cache" />
            </div>
            <Button type="submit" loading={run.isPending} disabled={!form.collegeId || !form.url}>Fetch and extract ({form.dynamic ? 5 : 1} credit{form.dynamic ? "s" : ""} if not cached)</Button>
          </form>
          <ErrorNote error={run.error} className="mt-4" />
          {run.data && <RunView r={run.data} onDone={() => run.reset()} />}
        </Panel>
        <div className="space-y-6">
          <Panel>
            <PanelTitle>Credit budget</PanelTitle>
            {credits ? <Gauge used={credits.used} cap={credits.cap} /> : null}
            {!credits?.configured && <p className="mt-3 text-sm text-warn">Scrapingdog isn't configured. Set SCRAPINGDOG_API_KEY on the server.</p>}
            <p className="mt-3 text-xs text-slate">Free plan budget: about 30 credits for 10 colleges × 3 pages, 20 for job searches, 10 for the live demo, the rest as buffer.</p>
          </Panel>
          <Panel>
            <PanelTitle sub="5 credits per new query; cached for 72 hours.">Refresh opportunities</PanelTitle>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); jobs.mutate(); }}>
              <Input value={jobQuery} onChange={(e) => setJobQuery(e.target.value)} aria-label="Google Jobs query" />
              <Button type="submit" variant="outline" loading={jobs.isPending}>Fetch Google Jobs</Button>
            </form>
            <ErrorNote error={jobs.error} className="mt-3" />
            {jobs.data && <p className="mt-3 text-sm text-success">{jobs.data.results.length} listings {jobs.data.fromCache ? "from cache" : `fetched, ${jobs.data.creditsSpent} credits`}.</p>}
          </Panel>
        </div>
      </div>
      <DiscoverPanel colleges={colleges.data?.results ?? []} />
      <Panel className="mt-6">
        <PanelTitle
          sub="Bulk apply takes only facts from official pages with a verbatim quote and a plausible value. They go live as unverified."
          action={pending.length > 0 && <Button size="sm" variant="accent" onClick={() => bulk.mutate()} loading={bulk.isPending}>Bulk apply official facts</Button>}
        >
          Pending reviews ({pending.length})
        </PanelTitle>
        {bulk.data && <p className="mb-4 text-sm text-success">{bulk.data.factsApplied} facts applied from {bulk.data.reviewsApplied} pages; {bulk.data.factsSkipped} skipped by the guards.</p>}
        <ErrorNote error={bulk.error} className="mb-4" />
        {pending.length === 0 ? <EmptyState title="Nothing to review" body="Extraction results appear here until you apply or discard them." /> : (
          <div className="space-y-6">{pending.map((r) => <ReviewCard key={r.id} r={r} collegeName={name(r.collegeId)} />)}</div>
        )}
      </Panel>
    </div>
  );
}

interface DiscoverResult { college: string; creditsSpent: number; note: string | null; steps: { url: string; label: string; status: string; creditsSpent: number; fromCache?: boolean; facts?: number; error?: string }[] }

/** Next phase: start at the official homepage and follow fee / admission / placement links automatically. */
function DiscoverPanel({ colleges }: { colleges: CollegeSummary[] }) {
  const [search, setSearch] = useState({ programme: "BCA", city: "", state: "" });
  const find = useMutation({ mutationFn: () => post<{ query: string; results: number; created: { id: string; name: string; website: string }[]; existing: { name: string }[]; rejected: { link: string; reason: string }[] }>("/admin/discover/search", search) });
  const qc = useQueryClient();
  const withSite = colleges.filter((c) => c.website);
  const [collegeId, setCollegeId] = useState("");
  const [pages, setPages] = useState(2);
  const [log, setLog] = useState<(DiscoverResult | { college: string; error: string })[]>([]);
  const [running, setRunning] = useState(false);
  const one = (id: string) => post<DiscoverResult>("/admin/scrape/discover", { collegeId: id, maxPages: pages });
  const runAll = async (ids: string[]) => {
    setRunning(true);
    setLog([]);
    for (const id of ids) {
      try {
        const r = await one(id);
        setLog((l) => [...l, r]);
      } catch (e) {
        const msg = (e as { response?: { data?: { error?: { message?: string; code?: string } } } }).response?.data?.error;
        setLog((l) => [...l, { college: colleges.find((c) => c.id === id)?.name ?? id, error: msg?.message ?? "Failed" }]);
        if (msg?.code === "credit_cap_reached" || msg?.code === "not_configured") break;
      }
    }
    setRunning(false);
    qc.invalidateQueries({ queryKey: ["reviews"] });
    qc.invalidateQueries({ queryKey: ["health"] });
  };
  const worst = (collegeId ? 1 : withSite.length) * (1 + pages);
  return (
    <Panel className="mt-6">
      <PanelTitle sub="Starts at each college's official homepage, follows the most relevant fee, admission and placement links, and extracts facts from each page. Pages already fetched cost nothing.">
        Discover official pages automatically
      </PanelTitle>
      <div className="grid gap-4 md:grid-cols-[1fr_160px_auto] md:items-end">
        <Field label="College">
          <Select value={collegeId} onChange={(e) => setCollegeId(e.target.value)}>
            <option value="">All {withSite.length} colleges with a website</option>
            {withSite.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Linked pages each">
          <Select value={pages} onChange={(e) => setPages(Number(e.target.value))}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</Select>
        </Field>
        <Button onClick={() => runAll(collegeId ? [collegeId] : withSite.map((c) => c.id))} loading={running} disabled={!withSite.length}>
          Discover and scrape (up to {worst} credits)
        </Button>
      </div>
      <div className="mt-6 border-t border-stone pt-5">
        <p className="label">Find new colleges with Google Search (5 credits)</p>
        <div className="grid gap-3 md:grid-cols-[160px_1fr_1fr_auto]">
          <Select value={search.programme} onChange={(e) => setSearch({ ...search, programme: e.target.value })} aria-label="Programme">{["BCA", "BTech CSE", "BSc Computer Science", "BSc Data Science", "BBA", "BCom", "BA Economics", "MCA", "MBA"].map((p) => <option key={p}>{p}</option>)}</Select>
          <Input placeholder="City" value={search.city} onChange={(e) => setSearch({ ...search, city: e.target.value })} aria-label="City" />
          <Input placeholder="State" value={search.state} onChange={(e) => setSearch({ ...search, state: e.target.value })} aria-label="State" />
          <Button variant="outline" onClick={() => find.mutate()} loading={find.isPending} disabled={search.city.length < 2 || search.state.length < 2}>Search</Button>
        </div>
        <ErrorNote error={find.error} className="mt-3" />
        {find.data && (
          <div className="mt-3 text-sm">
            <p>{find.data.results} results: <span className="font-semibold text-success">{find.data.created.length} new colleges added (hidden)</span>, {find.data.existing.length} already known, {find.data.rejected.length} skipped as portals or unrelated.</p>
            <ul className="mt-1 text-xs text-slate">{find.data.created.map((c) => <li key={c.id}>{c.name}, <span className="break-all">{c.website}</span></li>)}</ul>
            <p className="mt-1 text-xs text-slate">For whole states, use Campaigns.</p>
          </div>
        )}
      </div>
      {colleges.length > withSite.length && <p className="mt-2 text-xs text-slate">{colleges.length - withSite.length} colleges have no official website yet. Add them in Admin → Colleges to include them.</p>}
      {log.length > 0 && (
        <ul className="mt-5 space-y-3 border-t border-stone pt-4 text-sm">
          {log.map((r, i) => (
            <li key={i}>
              {"error" in r ? (
                <p><span className="font-semibold text-ink">{r.college}:</span> <span className="text-danger">{r.error}</span></p>
              ) : (
                <>
                  <p><span className="font-semibold text-ink">{r.college}:</span> {r.creditsSpent} credit{r.creditsSpent === 1 ? "" : "s"}</p>
                  <ul className="mt-1 space-y-0.5 text-xs">
                    {r.steps.map((s) => (
                      <li key={s.url} className={s.status === "ok" ? "text-ink" : "text-danger"}>
                        {s.status === "ok" ? "✓" : "✗"} <span className="break-all">{s.url}</span>{s.fromCache ? " (cache)" : ""}{s.facts !== undefined ? `, ${s.facts} facts` : ""}{s.error ? `, ${s.error}` : ""}
                      </li>
                    ))}
                  </ul>
                  {r.note && <p className="mt-1 text-xs text-warn">{r.note}</p>}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RunView({ r, onDone }: { r: RunResult; onDone: () => void }) {
  return (
    <div className="mt-6 space-y-4 border-t border-stone pt-6">
      <p className="text-sm">
        <span className="font-semibold text-ink">{r.evidence.title || "Untitled page"}</span>. {r.fromCache ? "Served from cache, 0 credits." : `Fetched live, ${r.creditsSpent} credit${r.creditsSpent > 1 ? "s" : ""}.`} {Math.round(r.evidence.bytes / 1024)} KB, {r.evidence.tableCount} tables. Classified as {r.sourceCategory === "official" ? "official source" : "third-party source"}.
      </p>
      {r.aiNote && <p className="rounded bg-brand-50 px-3 py-2 text-sm text-warn">{r.aiNote}</p>}
      <details><summary className="cursor-pointer text-sm font-semibold text-brand">Cleaned page text</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-stone-50 p-3 text-xs">{r.evidence.preview}</pre></details>
      {r.result && <p className="text-sm text-slate">{r.result.facts.length} facts extracted. Review them below.</p>}
      <Button size="sm" variant="ghost" onClick={onDone}>Close</Button>
    </div>
  );
}

function ReviewCard({ r, collegeName }: { r: Review; collegeName: string }) {
  const qc = useQueryClient();
  const facts = r.result?.facts ?? [];
  const [sel, setSel] = useState<number[]>(facts.map((_, i) => i));
  const apply = useMutation({ mutationFn: () => post(`/admin/reviews/${r.id}/apply`, { factIndexes: sel }), onSuccess: () => qc.invalidateQueries() });
  const discard = useMutation({ mutationFn: () => post(`/admin/reviews/${r.id}/discard`), onSuccess: () => qc.invalidateQueries({ queryKey: ["reviews"] }) });
  const extract = useMutation({ mutationFn: () => post(`/admin/reviews/${r.id}/extract`), onSuccess: () => qc.invalidateQueries({ queryKey: ["reviews"] }) });
  return (
    <div className="rounded-md border border-stone p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-ink">{collegeName}</p>
          <a href={r.url} className="link break-all text-xs" target="_blank" rel="noreferrer">{r.url}</a>
          <p className="text-xs text-slate">{r.sourceCategory === "official" ? "Official source" : "Third-party source"}, {relative(r.createdAt)}. {r.result?.pageAbout}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => discard.mutate()} loading={discard.isPending}>Discard</Button>
          <Button size="sm" variant="accent" onClick={() => apply.mutate()} loading={apply.isPending} disabled={!sel.length}>Apply {sel.length} as unverified</Button>
        </div>
      </div>
      {!r.result ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded bg-brand-50 px-3 py-2 text-sm text-warn">
          Page saved, not yet extracted.
          <Button size="sm" variant="outline" onClick={() => extract.mutate()} loading={extract.isPending}>Run AI extraction (no credits)</Button>
          <ErrorNote error={extract.error} className="w-full" />
        </div>
      ) : facts.length === 0 ? <p className="mt-3 text-sm text-slate">No relevant facts found on this page.{r.result?.usefulLinks.length ? " Try one of these links:" : ""}</p> : (
        <table className="table-base mt-3">
          <thead><tr><th className="w-8" /><th>Field</th><th>Value</th><th>Evidence from page</th></tr></thead>
          <tbody>
            {facts.map((f, i) => (
              <tr key={i}>
                <td><input type="checkbox" className="accent-[#6555E2]" checked={sel.includes(i)} onChange={() => setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]))} aria-label={`Include ${f.field}`} /></td>
                <td><code className="text-xs">{f.field.replace("course.", `${f.programme ?? "?"} `)}</code></td>
                <td className="num font-semibold text-ink">{f.numericValue ?? f.textValue}{f.reportingPeriod && <span className="block text-2xs font-normal text-slate">{f.reportingPeriod}</span>}</td>
                <td className="text-xs"><q className="italic">{f.evidenceQuote}</q>{f.scopeNote && <p className="mt-1 text-slate">{f.scopeNote}</p>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {r.result?.usefulLinks && r.result.usefulLinks.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">{r.result.usefulLinks.map((l) => <li key={l.url}><a className="link break-all" href={l.url} target="_blank" rel="noreferrer">{l.url}</a> <span className="text-slate">{l.why}</span></li>)}</ul>
      )}
      <ErrorNote error={apply.error} className="mt-3" />
    </div>
  );
}
