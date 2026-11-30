import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Trash2 } from "lucide-react";
import { del, get, patch, post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSkills } from "@/lib/hooks";
import { relative } from "@/lib/format";
import type { Opportunity } from "@/lib/types";
import { useHealth } from "@/components/brand";
import { Button, EmptyState, ErrorNote, Input, LoadingRows, PageHeader, Panel, Select, Tabs, Textarea } from "@/components/ui";

interface Application { id: string; opportunityId?: string; title: string; company: string; link?: string; stage: string; appliedOn?: string; deadline?: string; notes?: string; outcome?: string }
const STAGES = ["saved", "applied", "assessment", "interview", "offer", "rejected", "withdrawn"];

export default function Opportunities() {
  const [tab, setTab] = useState<"discover" | "tracker">("discover");
  const apps = useQuery({ queryKey: ["applications"], queryFn: () => get<{ results: Application[] }>("/applications") });
  return (
    <div>
      <PageHeader
        title="Internships and jobs"
        lead="Live listings from Google Jobs, fetched through Scrapingdog and matched against your skills. Always apply on the official link."
        actions={<Tabs value={tab} onChange={setTab} options={[{ value: "discover", label: "Discover" }, { value: "tracker", label: "My applications", count: apps.data?.results.length }]} />}
      />
      {tab === "discover" ? <Discover tracked={new Set(apps.data?.results.map((a) => a.opportunityId).filter(Boolean) as string[])} /> : <Tracker q={apps} />}
    </div>
  );
}

function Discover({ tracked }: { tracked: Set<string> }) {
  const { me } = useAuth();
  const health = useHealth();
  const qc = useQueryClient();
  const { name } = useSkills();
  const [kind, setKind] = useState<"all" | "internship" | "job">("all");
  const track = me?.profile?.career.targetTrack ?? "fullstack";
  const city = me?.profile?.career.preferredLocations?.[0] ?? me?.profile?.location?.city ?? "India";
  const role = me?.profile?.career.targetRoles?.[0] ?? { fullstack: "full stack developer", mobile: "flutter developer", data: "data analyst", cloud: "cloud engineer", security: "cybersecurity", "ai-ml": "machine learning" }[track] ?? "software developer";
  const [query, setQuery] = useState(`${role} intern ${city}`);
  const list = useQuery({ queryKey: ["opportunities", kind], queryFn: () => get<{ results: Opportunity[] }>("/opportunities", kind === "all" ? {} : { kind }) });
  const search = useMutation({ mutationFn: () => post<{ fromCache: boolean; fetchedAt: string; creditsSpent: number; results: Opportunity[] }>("/opportunities/search", { query }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["opportunities"] }); qc.invalidateQueries({ queryKey: ["health"] }); } });
  const trackIt = useMutation({
    mutationFn: (o: Opportunity) => post("/applications", { opportunityId: o.id, title: o.title, company: o.company, link: o.applyLinks[0]?.link ?? "", stage: "saved" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["applications"] }),
  });
  const results = search.data?.results ?? list.data?.results ?? [];
  const credits = health.data?.credits;

  return (
    <div className="space-y-6">
      <Panel>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); search.mutate(); }}>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search query" />
          <Button type="submit" loading={search.isPending} disabled={query.trim().length < 3}>Search live listings</Button>
        </form>
        <p className="mt-2 text-xs text-slate">
          A new search uses 5 Scrapingdog credits; repeated searches are served from cache for 72 hours at no cost.
          {credits && credits.configured && ` ${credits.used} of ${credits.cap} credits used on this server.`}
        </p>
        <ErrorNote error={search.error} className="mt-3" />
        {search.data && <p className="mt-3 text-sm text-forest">{search.data.fromCache ? "From cache" : "Fetched live"}: {search.data.results.length} listings, {relative(search.data.fetchedAt)}.</p>}
      </Panel>

      <div className="flex items-center justify-between">
        <Tabs value={kind} onChange={(v) => { setKind(v); search.reset(); }} options={[{ value: "all", label: "All" }, { value: "internship", label: "Internships" }, { value: "job", label: "Jobs" }]} />
        <p className="text-xs text-slate">{search.data ? `Results for "${query}"` : "All listings fetched so far"}</p>
      </div>

      {list.isLoading && <LoadingRows rows={4} />}
      {!list.isLoading && results.length === 0 && <EmptyState title="No listings yet" body="Run a search above. Listings come from public Google Jobs results, so we never show made-up openings." />}
      <ul className="space-y-4">
        {results.map((o) => (
          <li key={o.id} className="panel panel-pad">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-sans text-base font-bold">{o.title}</h3>
                  <span className={o.kind === "internship" ? "chip-gold" : "chip-neutral"}>{o.kind === "internship" ? "Internship" : "Job"}</span>
                  {o.match?.location === "remote" && <span className="chip-forest">Remote</span>}
                  {o.match?.location === "preferred" && <span className="chip-forest">Your preferred location</span>}
                </div>
                <p className="mt-0.5 text-sm text-ink">{o.company}, {o.location}</p>
                <p className="mt-1 text-xs text-slate">{o.extensions.join(", ")}{o.via ? `. Listed ${o.via.replace(/^via\s+/i, "on ")}` : ""}. Fetched {relative(o.source.fetchedAt)}.</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {o.applyLinks[0] && <a href={o.applyLinks[0].link} target="_blank" rel="noreferrer" className="btn-outline btn-sm">Apply <ExternalLink className="h-3.5 w-3.5" /></a>}
                <Button size="sm" variant={tracked.has(o.id) ? "ghost" : "primary"} disabled={tracked.has(o.id)} onClick={() => trackIt.mutate(o)}>{tracked.has(o.id) ? "Tracking" : "Track"}</Button>
              </div>
            </div>
            {o.match && o.skillsDetected.length > 0 && (
              <div className="mt-4 grid gap-3 border-t border-stone pt-3 text-xs sm:grid-cols-3">
                <div><p className="font-semibold text-forest">You have</p><p className="mt-0.5">{o.match.matchedSkills.map(name).join(", ") || "None yet"}</p></div>
                <div><p className="font-semibold text-bronze">Learning</p><p className="mt-0.5">{o.match.learningSkills.map(name).join(", ") || "—"}</p></div>
                <div><p className="font-semibold text-rust">To prepare</p><p className="mt-0.5">{o.match.missingSkills.map(name).join(", ") || "Nothing listed"}</p></div>
              </div>
            )}
            {o.match && <p className="mt-2 text-2xs text-slate">{o.match.note}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tracker({ q }: { q: ReturnType<typeof useQuery<{ results: Application[] }>> }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ title: "", company: "" });
  const create = useMutation({ mutationFn: () => post("/applications", { ...form, stage: "applied", appliedOn: new Date().toISOString().slice(0, 10) }), onSuccess: () => { setForm({ title: "", company: "" }); qc.invalidateQueries({ queryKey: ["applications"] }); } });
  if (q.isLoading) return <LoadingRows />;
  const rows = q.data?.results ?? [];
  const counts = STAGES.map((s) => ({ s, n: rows.filter((r) => r.stage === s).length })).filter((x) => x.n);
  return (
    <div className="space-y-6">
      <Panel>
        <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
          <Input placeholder="Role" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} aria-label="Role" />
          <Input placeholder="Company" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} aria-label="Company" />
          <Button type="submit" disabled={!form.title || !form.company} loading={create.isPending}>Add application</Button>
        </form>
        {counts.length > 0 && <p className="mt-3 text-sm text-slate">{counts.map((c) => `${c.n} ${c.s}`).join(", ")}</p>}
      </Panel>
      {rows.length === 0 ? <EmptyState title="No applications tracked" body="Track a listing from Discover, or add one you found elsewhere." /> : rows.map((a) => <AppRow key={a.id} a={a} />)}
    </div>
  );
}

function AppRow({ a }: { a: Application }) {
  const qc = useQueryClient();
  const [notes, setNotes] = useState(a.notes ?? "");
  const save = useMutation({ mutationFn: (b: Partial<Application>) => patch(`/applications/${a.id}`, b), onSuccess: () => qc.invalidateQueries({ queryKey: ["applications"] }) });
  const remove = useMutation({ mutationFn: () => del(`/applications/${a.id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["applications"] }) });
  return (
    <Panel>
      <div className="grid gap-4 md:grid-cols-[1fr_160px_150px_150px_auto] md:items-end">
        <div>
          <p className="font-semibold text-navy">{a.title}</p>
          <p className="text-sm text-slate">{a.company}{a.link && <>, <a className="link" href={a.link} target="_blank" rel="noreferrer">listing</a></>}</p>
        </div>
        <label className="text-xs text-slate">Stage<Select className="mt-1 h-9 capitalize" value={a.stage} onChange={(e) => save.mutate({ stage: e.target.value })}>{STAGES.map((s) => <option key={s} value={s}>{s}</option>)}</Select></label>
        <label className="text-xs text-slate">Applied on<input type="date" className="input mt-1 h-9" defaultValue={a.appliedOn} onChange={(e) => save.mutate({ appliedOn: e.target.value })} /></label>
        <label className="text-xs text-slate">Deadline / next date<input type="date" className="input mt-1 h-9" defaultValue={a.deadline} onChange={(e) => save.mutate({ deadline: e.target.value })} /></label>
        <button className="rounded p-2 text-slate hover:bg-rust-50 hover:text-rust" onClick={() => window.confirm("Remove this application?") && remove.mutate()} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
      </div>
      <Textarea className="mt-3" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (a.notes ?? "") && save.mutate({ notes })} placeholder="Interview rounds, contacts, outcome" aria-label="Notes" />
    </Panel>
  );
}
