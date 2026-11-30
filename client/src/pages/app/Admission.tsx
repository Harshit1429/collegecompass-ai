import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, ExternalLink, Trash2, X } from "lucide-react";
import { del, get, patch, post } from "@/lib/api";
import { cx, dateShort, uid } from "@/lib/format";
import { CollegePicker } from "@/components/CollegePicker";
import { Button, EmptyState, ErrorNote, Input, LoadingRows, PageHeader, Panel, PanelTitle, Progress, Select } from "@/components/ui";

interface Step { id: string; title: string; done: boolean; dueDate?: string; note?: string }
interface Tracker { id: string; collegeId: string; collegeName: string; course: string; website?: string; steps: Step[]; templateNotice?: string; updatedAt?: string }
interface Template { collegeId: string; collegeName: string; course: string; courses: string[]; website?: string; steps: Step[]; templateNotice: string }

const DOCS = ["Class 10 marksheet", "Class 12 marksheet", "Transfer certificate", "Migration certificate (if from another board)", "Character certificate", "Category / domicile certificate (if applicable)", "Government photo ID (e.g. Aadhaar)", "Passport-size photographs", "Entrance scorecard (if applicable)"];

const daysUntil = (d: string) => Math.round((Date.parse(`${d}T00:00:00`) - new Date(new Date().toDateString()).getTime()) / 86_400_000);

function dueLabel(s: Step) {
  if (!s.dueDate || s.done) return null;
  const n = daysUntil(s.dueDate);
  if (n < 0) return { text: `${-n} day${n === -1 ? "" : "s"} overdue`, cls: "chip-rust" };
  if (n === 0) return { text: "Due today", cls: "chip-gold" };
  if (n <= 7) return { text: `Due in ${n} day${n === 1 ? "" : "s"}`, cls: "chip-gold" };
  return { text: `Due ${dateShort(s.dueDate)}`, cls: "chip-neutral" };
}

export default function Admission() {
  const qc = useQueryClient();
  const trackers = useQuery({ queryKey: ["admission-trackers"], queryFn: () => get<{ results: Tracker[] }>("/admission-trackers") });
  const [pick, setPick] = useState<{ id: string; name: string } | null>(null);
  const [course, setCourse] = useState<string>("");
  const template = useQuery({
    queryKey: ["admission-template", pick?.id, course],
    queryFn: () => get<Template>(`/admission-template/${pick!.id}`, course ? { course } : undefined),
    enabled: !!pick,
    placeholderData: (p) => p,
  });
  const start = useMutation({
    mutationFn: () => {
      const t = template.data!;
      return post("/admission-trackers", { collegeId: t.collegeId, collegeName: t.collegeName, course: t.course, website: t.website, steps: t.steps, templateNotice: t.templateNotice });
    },
    onSuccess: () => {
      setPick(null);
      setCourse("");
      qc.invalidateQueries({ queryKey: ["admission-trackers"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  const existing = new Set(trackers.data?.results.map((t) => t.collegeId));
  const upcoming = (trackers.data?.results ?? [])
    .flatMap((t) => t.steps.filter((s) => s.dueDate && !s.done).map((s) => ({ ...s, college: t.collegeName })))
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 5);

  return (
    <div>
      <PageHeader title="Admission tracker" lead="One checklist per college. Start from a suggested list, then edit the steps and dates to match what the college publishes." />
      <Panel>
        <form className="flex flex-col gap-3 lg:flex-row lg:items-start" onSubmit={(e) => { e.preventDefault(); if (template.data) start.mutate(); }}>
          <div className="flex-1">
            <CollegePicker exclude={[...existing]} placeholder={pick ? pick.name : "Search the college you're applying to"} onPick={(c) => { setPick({ id: c.id, name: c.name }); setCourse(""); }} />
            {pick && <p className="mt-1.5 text-xs text-slate">Selected: <span className="font-medium text-ink">{pick.name}</span></p>}
          </div>
          {pick && (template.data?.courses.length ?? 0) > 1 && (
            <Select aria-label="Programme" className="lg:w-48" value={course || template.data?.course} onChange={(e) => setCourse(e.target.value)}>
              {template.data!.courses.map((c) => <option key={c}>{c}</option>)}
            </Select>
          )}
          <Button type="submit" disabled={!pick || !template.data} loading={start.isPending || (template.isFetching && !template.data)}>Start checklist</Button>
        </form>
        <ErrorNote error={start.error ?? template.error} className="mt-3" />
      </Panel>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          {trackers.isLoading && <LoadingRows />}
          <ErrorNote error={trackers.error} />
          {trackers.data?.results.length === 0 && <EmptyState title="No checklists yet" body="Search for a college above to start your first checklist." />}
          {trackers.data?.results.map((t) => <TrackerCard key={t.id} t={t} />)}
        </div>
        <div className="space-y-6 self-start">
          {upcoming.length > 0 && (
            <Panel>
              <PanelTitle sub="Across all your checklists.">Coming up</PanelTitle>
              <ul className="space-y-3 text-sm">
                {upcoming.map((s) => {
                  const d = dueLabel(s)!;
                  return (
                    <li key={s.id} className="flex items-start gap-2.5">
                      <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                      <div>
                        <p className="text-ink">{s.title}</p>
                        <p className="text-xs text-slate">{s.college} · <span className={d.cls === "chip-rust" ? "text-danger" : ""}>{d.text}</span></p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          <Panel>
            <PanelTitle sub="Commonly requested. Confirm the exact list with each college.">Documents to keep ready</PanelTitle>
            <ul className="space-y-1.5 text-sm">{DOCS.map((d) => <li key={d} className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand" />{d}</li>)}</ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function TrackerCard({ t }: { t: Tracker }) {
  const qc = useQueryClient();
  const [steps, setSteps] = useState(t.steps);
  const [draft, setDraft] = useState("");
  const save = useMutation({
    mutationFn: (s: Step[]) => patch(`/admission-trackers/${t.id}`, { steps: s }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["dashboard"] }); qc.invalidateQueries({ queryKey: ["admission-trackers"] }); },
  });
  const remove = useMutation({ mutationFn: () => del(`/admission-trackers/${t.id}`), onSuccess: () => { qc.invalidateQueries({ queryKey: ["admission-trackers"] }); qc.invalidateQueries({ queryKey: ["dashboard"] }); } });
  const update = (s: Step[]) => { setSteps(s); save.mutate(s); };
  const done = steps.filter((s) => s.done).length;
  return (
    <Panel>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link to={`/app/colleges/${t.collegeId}`} className="text-xl font-semibold text-ink hover:text-brand">{t.collegeName}</Link>
          <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate">
            <span className="chip-brand">{t.course}</span>
            {t.website && <a href={t.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-brand">Official website <ExternalLink className="h-3 w-3" /></a>}
            {save.isPending ? <span>Saving…</span> : save.isSuccess ? <span>Saved</span> : null}
          </p>
        </div>
        <button onClick={() => window.confirm(`Delete the checklist for ${t.collegeName}?`) && remove.mutate()} className="rounded p-2 text-slate hover:bg-danger-50 hover:text-danger" aria-label="Delete checklist"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="mt-4"><Progress label={done === steps.length && steps.length ? "All steps complete" : "Steps complete"} value={done} max={Math.max(1, steps.length)} tone={done === steps.length && steps.length ? "teal" : "forest"} /></div>
      {t.templateNotice && <p className="mt-3 rounded-lg bg-parchment px-3 py-2 text-xs text-slate">{t.templateNotice}</p>}
      <ol className="mt-4 divide-y divide-stone">
        {steps.map((s, i) => {
          const due = dueLabel(s);
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <input type="checkbox" className="h-4 w-4 accent-[#6555E2]" checked={s.done} onChange={() => update(steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))} aria-label={s.title} />
              <span className="num w-5 text-xs text-slate">{i + 1}</span>
              <span className={cx("min-w-[10rem] flex-1 text-sm", s.done && "text-slate line-through")}>{s.title}</span>
              {due && <span className={cx(due.cls, "text-[11px]")}>{due.text}</span>}
              <input type="date" className="input h-8 w-40 text-xs" value={s.dueDate ?? ""} onChange={(e) => update(steps.map((x) => (x.id === s.id ? { ...x, dueDate: e.target.value || undefined } : x)))} aria-label={`Due date for ${s.title}`} />
              <button className="rounded p-1 text-slate hover:text-danger" onClick={() => update(steps.filter((x) => x.id !== s.id))} aria-label={`Remove ${s.title}`}><X className="h-4 w-4" /></button>
            </li>
          );
        })}
      </ol>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { update([...steps, { id: uid(), title: draft.trim().slice(0, 200), done: false }]); setDraft(""); } }}>
        <Input className="h-9" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a step this college requires" maxLength={200} />
        <Button size="sm" variant="outline" type="submit">Add step</Button>
      </form>
      <ErrorNote error={save.error ?? remove.error} className="mt-3" />
    </Panel>
  );
}
