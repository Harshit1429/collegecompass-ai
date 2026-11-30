import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, X } from "lucide-react";
import { del, get, patch, post } from "@/lib/api";
import { cx, uid } from "@/lib/format";
import type { CollegeSummary } from "@/lib/types";
import { Button, EmptyState, ErrorNote, Input, LoadingRows, PageHeader, Panel, PanelTitle, Progress, Select } from "@/components/ui";

interface Step { id: string; title: string; done: boolean; dueDate?: string; note?: string }
interface Tracker { id: string; collegeId: string; collegeName: string; course: string; steps: Step[]; templateNotice?: string }

const DOCS = ["Class 10 marksheet", "Class 12 marksheet", "Transfer certificate", "Migration certificate (if from another board)", "Character certificate", "Category / domicile certificate (if applicable)", "Government photo ID (e.g. Aadhaar)", "Passport-size photographs", "Entrance scorecard (if applicable)"];

export default function Admission() {
  const qc = useQueryClient();
  const trackers = useQuery({ queryKey: ["admission-trackers"], queryFn: () => get<{ results: Tracker[] }>("/admission-trackers") });
  const colleges = useQuery({ queryKey: ["colleges", "all"], queryFn: () => get<{ results: CollegeSummary[] }>("/colleges") });
  const [pick, setPick] = useState("");
  const start = useMutation({
    mutationFn: async () => {
      const t = await get<{ collegeId: string; collegeName: string; steps: Step[]; templateNotice: string }>(`/admission-template/${pick}`);
      return post("/admission-trackers", { ...t, course: "BCA" });
    },
    onSuccess: () => { setPick(""); qc.invalidateQueries({ queryKey: ["admission-trackers"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); },
  });
  const existing = new Set(trackers.data?.results.map((t) => t.collegeId));

  return (
    <div>
      <PageHeader title="Admission tracker" lead="One checklist per college. Every college runs its own process, so edit the steps to match what the college publishes." />
      <Panel>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); start.mutate(); }}>
          <Select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="College">
            <option value="">Choose a college you're applying to</option>
            {colleges.data?.results.filter((c) => !existing.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Button type="submit" disabled={!pick} loading={start.isPending}>Start checklist</Button>
        </form>
        <p className="mt-2 text-xs text-slate">For questions about a specific college's process, open the college page and use the admission assistant.</p>
        <ErrorNote error={start.error} className="mt-3" />
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          {trackers.isLoading && <LoadingRows />}
          {trackers.data?.results.length === 0 && <EmptyState title="No checklists yet" body="Choose a college above to start." />}
          {trackers.data?.results.map((t) => <TrackerCard key={t.id} t={t} />)}
        </div>
        <Panel className="self-start">
          <PanelTitle sub="Commonly requested. Confirm the exact list with each college.">Documents to keep ready</PanelTitle>
          <ul className="space-y-1.5 text-sm">{DOCS.map((d) => <li key={d} className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gold" />{d}</li>)}</ul>
        </Panel>
      </div>
    </div>
  );
}

function TrackerCard({ t }: { t: Tracker }) {
  const qc = useQueryClient();
  const [steps, setSteps] = useState(t.steps);
  const [draft, setDraft] = useState("");
  const save = useMutation({ mutationFn: (s: Step[]) => patch(`/admission-trackers/${t.id}`, { steps: s }), onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }) });
  const remove = useMutation({ mutationFn: () => del(`/admission-trackers/${t.id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["admission-trackers"] }) });
  const update = (s: Step[]) => { setSteps(s); save.mutate(s); };
  return (
    <Panel>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link to={`/app/colleges/${t.collegeId}`} className="font-serif text-xl text-navy hover:text-teal">{t.collegeName}</Link>
          <p className="text-xs text-slate">{t.course}</p>
        </div>
        <button onClick={() => window.confirm("Delete this checklist?") && remove.mutate()} className="rounded p-2 text-slate hover:bg-rust-50 hover:text-rust" aria-label="Delete checklist"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="mt-4"><Progress label="Steps complete" value={steps.filter((s) => s.done).length} max={steps.length} /></div>
      {t.templateNotice && <p className="mt-3 rounded bg-gold-50 px-3 py-2 text-xs text-bronze">{t.templateNotice}</p>}
      <ol className="mt-4 divide-y divide-stone">
        {steps.map((s, i) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <input type="checkbox" className="h-4 w-4 accent-[#244C40]" checked={s.done} onChange={() => update(steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))} aria-label={s.title} />
            <span className="num w-5 text-xs text-slate">{i + 1}</span>
            <span className={cx("flex-1 text-sm", s.done && "text-slate line-through")}>{s.title}</span>
            <input type="date" className="input h-8 w-40 text-xs" value={s.dueDate ?? ""} onChange={(e) => update(steps.map((x) => (x.id === s.id ? { ...x, dueDate: e.target.value || undefined } : x)))} aria-label={`Due date for ${s.title}`} />
            <button className="rounded p-1 text-slate hover:text-rust" onClick={() => update(steps.filter((x) => x.id !== s.id))} aria-label={`Remove ${s.title}`}><X className="h-4 w-4" /></button>
          </li>
        ))}
      </ol>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { update([...steps, { id: uid(), title: draft.trim(), done: false }]); setDraft(""); } }}>
        <Input className="h-9" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a step this college requires" />
        <Button size="sm" variant="outline" type="submit">Add</Button>
      </form>
    </Panel>
  );
}
