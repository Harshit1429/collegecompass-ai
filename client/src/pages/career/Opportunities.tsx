import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Trash2 } from "lucide-react";
import { del, get, patch, post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSkills } from "@/lib/hooks";
import { relative } from "@/lib/format";
import type { Opportunity } from "@/lib/types";
import { Button, EmptyState, ErrorNote, Input, LoadingRows, PageHeader, Panel, Select, Tabs, Textarea } from "@/components/ui";

interface Application { id: string; opportunityId?: string; title: string; company: string; link?: string; stage: string; appliedOn?: string; deadline?: string; notes?: string; outcome?: string }
interface SearchResult { status: "running" | "done" | "failed"; query: string; source?: string; fromCache?: boolean; fetchedAt?: string; error?: string; results: Opportunity[] }
const suggestions = (role: string, city: string) => [...new Set([`${role} intern ${city}`, `${role} fresher`, `${role} remote internship`, `software developer intern ${city}`])].slice(0, 4);
const STAGES = ["saved", "applied", "assessment", "interview", "offer", "rejected", "withdrawn"];

export default function Opportunities() {
  const [tab, setTab] = useState<"discover" | "tracker">("discover");
  const apps = useQuery({ queryKey: ["applications"], queryFn: () => get<{ results: Application[] }>("/applications") });
  return (
    <div>
      <PageHeader
        title="Internships and jobs"
        lead="Live internship and job listings matched against your skills. Every listing links to where it was posted."
        actions={<Tabs value={tab} onChange={setTab} options={[{ value: "discover", label: "Discover" }, { value: "tracker", label: "My applications", count: apps.data?.results.length }]} />}
      />
      {tab === "discover" ? <Discover tracked={new Set(apps.data?.results.map((a) => a.opportunityId).filter(Boolean) as string[])} /> : <Tracker q={apps} />}
    </div>
  );
}

function Discover({ tracked }: { tracked: Set<string> }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const { name } = useSkills();
  const [kind, setKind] = useState<"all" | "internship" | "job">("all");
  const track = me?.profile?.career.targetTrack ?? "fullstack";
  const city = me?.profile?.career.preferredLocations?.[0] ?? me?.profile?.location?.city ?? "India";
  const role = me?.profile?.career.targetRoles?.[0] ?? { fullstack: "full stack developer", mobile: "flutter developer", data: "data analyst", cloud: "cloud engineer", security: "cybersecurity", "ai-ml": "machine learning" }[track] ?? "software developer";
  const [query, setQuery] = useState(`${role} intern ${city}`);
  const [searchId, setSearchId] = useState<string | null>(null);
  const [found, setFound] = useState<SearchResult | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const list = useQuery({ queryKey: ["opportunities", kind], queryFn: () => get<{ results: Opportunity[] }>("/opportunities", kind === "all" ? {} : { kind }) });
  const finish = (r: SearchResult) => {
    setFound(r);
    setSearchId(null);
    qc.invalidateQueries({ queryKey: ["opportunities"] });
    qc.invalidateQueries({ queryKey: ["health"] });
  };
  const search = useMutation({
    mutationFn: (q: string) => post<SearchResult & { id?: string }>("/opportunities/search", { query: q }),
    onMutate: () => { setFound(null); setStartedAt(Date.now()); },
    onSuccess: (r) => (r.status === "running" && r.id ? setSearchId(r.id) : finish(r)),
  });
  const status = useQuery({
    queryKey: ["job-search", searchId],
    queryFn: () => get<SearchResult>(`/opportunities/search/${searchId}`),
    enabled: !!searchId,
    refetchInterval: (q) => (q.state.data?.status === "running" || !q.state.data ? 2500 : false),
  });
  useEffect(() => {
    if (status.data && status.data.status !== "running") finish(status.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.data?.status]);
  // First visit with nothing fetched yet: search for the student's own target role once.
  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoRan.current && list.data && list.data.results.length === 0 && kind === "all") {
      autoRan.current = true;
      search.mutate(query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data]);
  const running = search.isPending || !!searchId;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  const trackIt = useMutation({
    mutationFn: (o: Opportunity) => post("/applications", { opportunityId: o.id, title: o.title, company: o.company, link: o.applyLinks[0]?.link ?? "", stage: "saved" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["applications"] }),
  });
  const fromSearch = found?.results.filter((o) => kind === "all" || o.kind === kind);
  const results = fromSearch && fromSearch.length ? fromSearch : list.data?.results ?? [];
  const elapsed = Math.round((Date.now() - startedAt) / 1000);

  return (
    <div className="space-y-6">
      <Panel>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); if (!running) search.mutate(query.trim()); }}>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search query" placeholder="Role and city, e.g. react developer intern Pune" />
          <Button type="submit" loading={running} disabled={query.trim().length < 3}>Search live listings</Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {suggestions(role, city).map((sug) => (
            <button key={sug} type="button" className="chip-neutral px-3 py-1 hover:text-ink" disabled={running} onClick={() => { setQuery(sug); search.mutate(sug); }}>{sug}</button>
          ))}
        </div>
        {running && (
          <div className="mt-4 flex items-center gap-3 rounded-xl bg-parchment px-4 py-3 text-sm text-ink" role="status">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden />
            Searching live listings{elapsed > 2 ? ` (${elapsed}s)` : ""}. Results usually arrive within 20 seconds; you can keep browsing below.
          </div>
        )}
        <ErrorNote error={search.error ?? status.error} className="mt-3" />
        {found && found.status === "failed" && <p className="mt-3 text-sm text-danger">Live search didn't return listings this time. Try a broader search, for example without the city.</p>}
        {found && found.status !== "failed" && (
          <p className="mt-3 text-sm text-success">
            {found.results.length ? `${found.results.length} ${found.results.length === 1 ? "listing" : "listings"} for "${found.query}"` : `No open listings found for "${found.query}". Try a broader search.`}
            {found.results.length ? ` from ${found.source ?? "Google Jobs"}${found.fromCache ? ", saved earlier" : ""}.` : ""}
          </p>
        )}
      </Panel>

      <div className="flex items-center justify-between">
        <Tabs value={kind} onChange={(v) => setKind(v)} options={[{ value: "all", label: "All" }, { value: "internship", label: "Internships" }, { value: "job", label: "Jobs" }]} />
        <p className="text-xs text-slate">{fromSearch?.length ? `Results for "${found!.query}"` : "Latest listings"}</p>
      </div>

      {list.isLoading && <LoadingRows rows={4} />}
      {!list.isLoading && !running && results.length === 0 && <EmptyState title="No listings yet" body="Search for a role above. Every listing links to the page where it was posted." />}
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
                <p className="mt-1 text-xs text-slate">{[o.extensions.join(", "), o.via ? `Listed ${o.via.replace(/^via\s+/i, "on ")}` : null, `Found ${relative(o.source.fetchedAt)}`].filter(Boolean).join(". ")}.</p>
                {o.description && o.source.api === "gemini-search" && <p className="mt-1.5 max-w-2xl text-sm text-slate">{o.description}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                {o.applyLinks[0] && <a href={o.applyLinks[0].link} target="_blank" rel="noreferrer" className="btn-outline btn-sm">Apply <ExternalLink className="h-3.5 w-3.5" /></a>}
                <Button size="sm" variant={tracked.has(o.id) ? "ghost" : "primary"} disabled={tracked.has(o.id)} onClick={() => trackIt.mutate(o)}>{tracked.has(o.id) ? "Tracking" : "Track"}</Button>
              </div>
            </div>
            {o.match && o.skillsDetected.length > 0 && (
              <div className="mt-4 grid gap-3 border-t border-stone pt-3 text-xs sm:grid-cols-3">
                <div><p className="font-semibold text-success">You have</p><p className="mt-0.5">{o.match.matchedSkills.map(name).join(", ") || "None yet"}</p></div>
                <div><p className="font-semibold text-warn">Learning</p><p className="mt-0.5">{o.match.learningSkills.map(name).join(", ") || "—"}</p></div>
                <div><p className="font-semibold text-danger">To prepare</p><p className="mt-0.5">{o.match.missingSkills.map(name).join(", ") || "Nothing listed"}</p></div>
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
          <p className="font-semibold text-ink">{a.title}</p>
          <p className="text-sm text-slate">{a.company}{a.link && <>, <a className="link" href={a.link} target="_blank" rel="noreferrer">listing</a></>}</p>
        </div>
        <label className="text-xs text-slate">Stage<Select className="mt-1 h-9 capitalize" value={a.stage} onChange={(e) => save.mutate({ stage: e.target.value })}>{STAGES.map((s) => <option key={s} value={s}>{s}</option>)}</Select></label>
        <label className="text-xs text-slate">Applied on<input type="date" className="input mt-1 h-9" defaultValue={a.appliedOn} onChange={(e) => save.mutate({ appliedOn: e.target.value })} /></label>
        <label className="text-xs text-slate">Deadline / next date<input type="date" className="input mt-1 h-9" defaultValue={a.deadline} onChange={(e) => save.mutate({ deadline: e.target.value })} /></label>
        <button className="rounded p-2 text-slate hover:bg-danger-50 hover:text-danger" onClick={() => window.confirm("Remove this application?") && remove.mutate()} aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
      </div>
      <Textarea className="mt-3" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (a.notes ?? "") && save.mutate({ notes })} placeholder="Interview rounds, contacts, outcome" aria-label="Notes" />
    </Panel>
  );
}
