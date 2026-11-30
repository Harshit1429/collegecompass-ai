import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles, Trash2 } from "lucide-react";
import { del, get, patch, post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useSkills } from "@/lib/hooks";
import { cx, uid } from "@/lib/format";
import { Button, EmptyState, ErrorNote, Field, Input, LoadingRows, PageHeader, Panel, PanelTitle, Progress, Select, Tabs } from "@/components/ui";

interface Template { id: string; title: string; track: string; level: string; summary: string; skills: string[]; features: string[]; stack: string[] }
interface Milestone { id: string; title: string; done: boolean; dueDate?: string }
interface Project { id: string; title: string; templateId?: string; level: string; status: "idea" | "building" | "done"; repoUrl?: string; skills: string[]; milestones: Milestone[]; notes?: string; plan?: Plan }
interface Plan { title: string; pitch: string; skillsDeveloped: string[]; stack: { layer: string; choice: string; why: string }[]; features: { name: string; priority: string }[]; dataModel: { entity: string; fields: string[] }[]; apiEndpoints: { method: string; path: string; purpose: string }[]; milestones: { title: string; tasks: string[]; estimatedHours: number }[]; githubTips: string[] }

export default function Projects() {
  const [tab, setTab] = useState<"discover" | "mine">("discover");
  const mine = useQuery({ queryKey: ["projects"], queryFn: () => get<{ results: Project[] }>("/projects") });
  return (
    <div>
      <PageHeader title="Projects" lead="Move from tutorials to things you've built. Pick a project at your level, plan it, and track milestones." actions={<Tabs value={tab} onChange={setTab} options={[{ value: "discover", label: "Find a project" }, { value: "mine", label: "My projects", count: mine.data?.results.length }]} />} />
      {tab === "discover" ? <Discover onSaved={() => setTab("mine")} /> : <Mine q={mine} />}
    </div>
  );
}

function Discover({ onSaved }: { onSaved: () => void }) {
  const { me } = useAuth();
  const qc = useQueryClient();
  const { name } = useSkills();
  const [track, setTrack] = useState(me?.profile?.career.targetTrack ?? "fullstack");
  const [level, setLevel] = useState("");
  const [idea, setIdea] = useState("");
  const [planLevel, setPlanLevel] = useState("intermediate");
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => get<{ results: Template[] }>("/project-templates") });
  const done = new Set(me?.profile?.skills.filter((s) => s.status === "completed").map((s) => s.id) ?? []);
  const plan = useMutation({ mutationFn: (v: { idea: string; level: string; templateId?: string }) => post<{ plan: Plan }>("/projects/plan", v) });
  const create = useMutation({
    mutationFn: (p: Partial<Project>) => post("/projects", p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); onSaved(); },
  });
  const rows = (templates.data?.results ?? []).filter((t) => t.track === track && (!level || t.level === level));

  const saveTemplate = (t: Template) => create.mutate({ title: t.title, templateId: t.id, level: t.level, status: "idea", skills: t.skills, milestones: t.features.map((f) => ({ id: uid(), title: f, done: false })) });
  const savePlan = (p: Plan) => create.mutate({ title: p.title, level: planLevel, status: "idea", skills: [], milestones: p.milestones.map((m) => ({ id: uid(), title: m.title, done: false })), plan: p });

  return (
    <div className="space-y-6">
      <Panel>
        <PanelTitle sub="Describe any idea. You'll get a stack, features, data model, API design and milestones sized to your level.">
          <span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4 text-gold" /> Plan my own project</span>
        </PanelTitle>
        <form className="grid gap-3 md:grid-cols-[1fr_180px_auto]" onSubmit={(e) => { e.preventDefault(); plan.mutate({ idea, level: planLevel }); }}>
          <Input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="A hostel mess menu and feedback app for my college" aria-label="Project idea" />
          <Select value={planLevel} onChange={(e) => setPlanLevel(e.target.value)} aria-label="Level"><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></Select>
          <Button type="submit" loading={plan.isPending} disabled={idea.trim().length < 3}>Plan it</Button>
        </form>
        <ErrorNote error={plan.error} className="mt-3" />
        {plan.data && <PlanView p={plan.data.plan} onSave={() => savePlan(plan.data!.plan)} saving={create.isPending} />}
      </Panel>

      <div className="flex flex-wrap items-center gap-3">
        <Select className="w-64" value={track} onChange={(e) => setTrack(e.target.value)} aria-label="Track">
          <option value="fullstack">Full-stack web</option><option value="mobile">Mobile</option><option value="data">Data</option><option value="cloud">Cloud & DevOps</option><option value="security">Cybersecurity</option>
        </Select>
        <Select className="w-44" value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Level"><option value="">All levels</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></Select>
      </div>
      {templates.isLoading && <LoadingRows />}
      {rows.length === 0 && !templates.isLoading && <EmptyState title="No templates for this filter" body="Plan your own project above instead." />}
      <div className="divide-y divide-stone border-y border-stone">
        {rows.map((t) => {
          const have = t.skills.filter((s) => done.has(s)).length;
          return (
            <article key={t.id} className="grid gap-4 py-6 md:grid-cols-[1fr_220px]">
              <div>
                <div className="flex flex-wrap items-center gap-2"><h3 className="font-sans text-base font-bold">{t.title}</h3><span className="chip-neutral capitalize">{t.level}</span></div>
                <p className="mt-1 text-sm text-ink">{t.summary}</p>
                <p className="mt-2 text-xs text-slate">Features: {t.features.join(", ")}</p>
                <p className="mt-1 text-xs text-slate">Stack: {t.stack.join(", ")}</p>
                <p className="mt-1 text-xs text-slate">Skills it builds: {t.skills.map(name).join(", ")}. You already know {have} of {t.skills.length}.</p>
              </div>
              <div className="flex flex-col gap-2 md:items-end">
                <Button size="sm" onClick={() => saveTemplate(t)} loading={create.isPending}>Start this project</Button>
                <Button size="sm" variant="outline" onClick={() => { setPlanLevel(t.level); plan.mutate({ idea: t.title, level: t.level, templateId: t.id }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Get a detailed plan</Button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function PlanView({ p, onSave, saving }: { p: Plan; onSave: () => void; saving: boolean }) {
  return (
    <div className="mt-6 border-t border-stone pt-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h3 className="text-2xl">{p.title}</h3><p className="mt-1 max-w-prose text-sm">{p.pitch}</p></div>
        <Button variant="accent" onClick={onSave} loading={saving}>Save to my projects</Button>
      </div>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <div>
          <p className="text-sm font-semibold text-navy">Stack</p>
          <ul className="mt-2 space-y-1.5 text-sm">{p.stack.map((s) => <li key={s.layer}><span className="font-semibold">{s.layer}:</span> {s.choice} <span className="text-slate">({s.why})</span></li>)}</ul>
          <p className="mt-4 text-sm font-semibold text-navy">Features</p>
          <ul className="mt-2 space-y-1 text-sm">{p.features.map((f) => <li key={f.name} className="flex gap-2"><span className={cx("chip", f.priority === "must" ? "chip-forest" : f.priority === "should" ? "chip-gold" : "chip-neutral")}>{f.priority}</span>{f.name}</li>)}</ul>
        </div>
        <div>
          <p className="text-sm font-semibold text-navy">Data model</p>
          <ul className="mt-2 space-y-1 text-sm">{p.dataModel.map((d) => <li key={d.entity}><span className="font-semibold">{d.entity}</span>: <span className="text-slate">{d.fields.join(", ")}</span></li>)}</ul>
          <p className="mt-4 text-sm font-semibold text-navy">API</p>
          <ul className="mt-2 space-y-1 text-xs">{p.apiEndpoints.map((a) => <li key={a.method + a.path}><code className="rounded bg-parchment px-1.5 py-0.5 text-navy">{a.method} {a.path}</code> <span className="text-slate">{a.purpose}</span></li>)}</ul>
        </div>
      </div>
      <p className="mt-6 text-sm font-semibold text-navy">Milestones</p>
      <ol className="mt-2 grid gap-3 md:grid-cols-2">
        {p.milestones.map((m, i) => (
          <li key={m.title} className="rounded border border-stone p-3 text-sm">
            <p className="font-semibold">{i + 1}. {m.title} <span className="num text-xs font-normal text-slate">about {m.estimatedHours} h</span></p>
            <ul className="mt-1 list-disc pl-4 text-xs text-slate">{m.tasks.map((t) => <li key={t}>{t}</li>)}</ul>
          </li>
        ))}
      </ol>
      {p.githubTips.length > 0 && <p className="mt-4 text-xs text-slate">GitHub: {p.githubTips.join(" ")}</p>}
    </div>
  );
}

function Mine({ q }: { q: ReturnType<typeof useQuery<{ results: Project[] }>> }) {
  if (q.isLoading) return <LoadingRows />;
  if (q.error) return <ErrorNote error={q.error} />;
  if (!q.data?.results.length) return <EmptyState title="No projects yet" body="Start one from a template or plan your own idea." />;
  return <div className="space-y-4">{q.data.results.map((p) => <ProjectCard key={p.id} p={p} />)}</div>;
}

function ProjectCard({ p }: { p: Project }) {
  const qc = useQueryClient();
  const [ms, setMs] = useState(p.milestones);
  const [draft, setDraft] = useState("");
  const [repo, setRepo] = useState(p.repoUrl ?? "");
  const save = useMutation({ mutationFn: (body: Partial<Project>) => patch(`/projects/${p.id}`, body), onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }) });
  const remove = useMutation({ mutationFn: () => del(`/projects/${p.id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }) });
  const update = (next: Milestone[]) => { setMs(next); save.mutate({ milestones: next }); };
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="font-sans text-base font-bold">{p.title}</h3><p className="text-xs capitalize text-slate">{p.level}</p></div>
        <div className="flex items-center gap-2">
          <Select className="h-8 w-36 text-[13px]" value={p.status} onChange={(e) => save.mutate({ status: e.target.value as Project["status"] })} aria-label="Status"><option value="idea">Idea</option><option value="building">Building</option><option value="done">Done</option></Select>
          <button onClick={() => window.confirm("Delete this project?") && remove.mutate()} className="rounded p-2 text-slate hover:bg-rust-50 hover:text-rust" aria-label="Delete project"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="mt-4"><Progress label="Milestones" value={ms.filter((m) => m.done).length} max={ms.length || 1} tone="teal" /></div>
      <ul className="mt-4 space-y-2">
        {ms.map((m) => (
          <li key={m.id} className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-[#244C40]" checked={m.done} onChange={() => update(ms.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)))} aria-label={m.title} />
            <span className={cx("flex-1", m.done && "text-slate line-through")}>{m.title}</span>
            <input type="date" className="input h-8 w-40 text-xs" value={m.dueDate ?? ""} onChange={(e) => update(ms.map((x) => (x.id === m.id ? { ...x, dueDate: e.target.value || undefined } : x)))} aria-label={`Due date for ${m.title}`} />
          </li>
        ))}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { update([...ms, { id: uid(), title: draft.trim(), done: false }]); setDraft(""); } }}>
        <Input className="h-9" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a milestone" />
        <Button size="sm" variant="outline" type="submit">Add</Button>
      </form>
      <div className="mt-4">
        <Field label="GitHub repository"><Input className="h-9" value={repo} onChange={(e) => setRepo(e.target.value)} onBlur={() => repo !== (p.repoUrl ?? "") && save.mutate({ repoUrl: repo })} placeholder="https://github.com/you/project" /></Field>
      </div>
      <ErrorNote error={save.error} className="mt-3" />
    </Panel>
  );
}
