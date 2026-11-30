import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { del, get, patch, post } from "@/lib/api";
import { useCourses } from "@/lib/hooks";
import { cx } from "@/lib/format";
import { Button, EmptyState, ErrorNote, Field, Input, LoadingRows, PageHeader, Panel, PanelTitle, Progress, Textarea } from "@/components/ui";

interface Item { id: string; label: string; skillId: string | null; done: boolean }
interface Stage { title: string; objective: string; estimatedHours: number; items: Item[]; assignments: string[]; project: string; assessment: string; courseIds: string[] }
interface Roadmap { id: string; goal: string; track: string | null; summary: string; milestones: string[]; stages: Stage[]; hoursPerWeek: number; notes: string; goalDate: string | null; generatedBy: string; createdAt: string }

export default function RoadmapPage() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["roadmaps"], queryFn: () => get<{ results: Roadmap[] }>("/roadmaps") });
  const [goal, setGoal] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const gen = useMutation({
    mutationFn: () => post<Roadmap>("/roadmaps/generate", { goal }),
    onSuccess: (r) => {
      setGoal("");
      setActive(r.id);
      qc.invalidateQueries({ queryKey: ["roadmaps"] });
    },
  });
  const roadmaps = list.data?.results ?? [];
  const current = roadmaps.find((r) => r.id === active) ?? roadmaps[0];

  return (
    <div>
      <PageHeader title="Learning roadmap" lead="Describe where you want to get to. You'll get stages, assignments, projects and checkpoints, with courses attached only from our catalogue." />
      <Panel>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); gen.mutate(); }}>
          <Input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="I want to become a Flutter developer" aria-label="Your goal" />
          <Button type="submit" loading={gen.isPending} disabled={goal.trim().length < 3}>Generate roadmap</Button>
        </form>
        <div className="mt-3 flex flex-wrap gap-2">
          {["I want to become a Flutter developer", "Full-stack developer with React and Node", "Data analyst using SQL and Power BI", "Cloud engineer on AWS"].map((g) => (
            <button key={g} className="chip-neutral hover:text-ink" onClick={() => setGoal(g)}>{g}</button>
          ))}
        </div>
        <ErrorNote error={gen.error} className="mt-3" />
      </Panel>

      {list.isLoading && <div className="mt-6"><LoadingRows /></div>}
      {roadmaps.length > 1 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {roadmaps.map((r) => (
            <button key={r.id} onClick={() => setActive(r.id)} className={cx("rounded border px-3 py-1.5 text-sm", current?.id === r.id ? "border-brand bg-brand text-white" : "border-stone bg-white text-ink hover:border-slate-300")}>{r.goal}</button>
          ))}
        </div>
      )}
      {!list.isLoading && roadmaps.length === 0 && <div className="mt-6"><EmptyState title="No roadmaps yet" body="Type a goal above. Your roadmap is saved so you can track progress." /></div>}
      {current && <RoadmapView key={current.id} r={current} />}
    </div>
  );
}

function RoadmapView({ r }: { r: Roadmap }) {
  const qc = useQueryClient();
  const [state, setState] = useState(r);
  useEffect(() => setState(r), [r]);
  const courses = useCourses({});
  const byId = new Map((courses.data?.results ?? []).map((c) => [c.id, c]));
  const save = useMutation({ mutationFn: (body: Partial<Roadmap>) => patch(`/roadmaps/${r.id}`, body), onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }) });
  const remove = useMutation({ mutationFn: () => del(`/roadmaps/${r.id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["roadmaps"] }) });

  const toggle = (si: number, ii: number) => {
    const stages = state.stages.map((s, a) => (a !== si ? s : { ...s, items: s.items.map((it, b) => (b !== ii ? it : { ...it, done: !it.done })) }));
    setState({ ...state, stages });
    save.mutate({ stages });
  };
  const done = state.stages.reduce((n, s) => n + s.items.filter((i) => i.done).length, 0);
  const total = state.stages.reduce((n, s) => n + s.items.length, 0);
  const remainingHours = state.stages.reduce((n, s) => n + (s.items.length ? s.estimatedHours * (s.items.filter((i) => !i.done).length / s.items.length) : 0), 0);
  const weeks = Math.ceil(remainingHours / Math.max(1, state.hoursPerWeek));

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-4">
        <Panel>
          <h2 className="text-2xl">{state.goal}</h2>
          <p className="mt-2 max-w-prose text-sm text-ink">{state.summary}</p>
          <p className="mt-2 text-xs text-slate">{state.generatedBy === "ai" || state.generatedBy === "openai" ? "Designed by AI, mapped to our skill catalogue." : "Built from the CollegeCompass skill graph (AI not configured)."}</p>
        </Panel>
        {state.stages.map((s, si) => {
          const sd = s.items.filter((i) => i.done).length;
          return (
            <Panel key={si}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-sans text-base font-bold">{si + 1}. {s.title}</h3>
                <span className="num text-xs text-slate">{sd}/{s.items.length} done, about {s.estimatedHours} h</span>
              </div>
              <p className="mt-1 text-sm text-slate">{s.objective}</p>
              <ul className="mt-4 space-y-2">
                {s.items.map((it, ii) => (
                  <li key={it.id}>
                    <label className="flex cursor-pointer items-start gap-3 text-sm">
                      <input type="checkbox" checked={it.done} onChange={() => toggle(si, ii)} className="mt-0.5 h-4 w-4 accent-[#6555E2]" />
                      <span className={cx(it.done && "text-slate line-through")}>{it.label}</span>
                      {!it.skillId && <span className="chip-neutral">extra topic</span>}
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-4 grid gap-4 border-t border-stone pt-4 text-sm md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-ink">Assignments</p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-slate">{s.assignments.map((a) => <li key={a}>{a}</li>)}</ul>
                </div>
                <div className="space-y-2">
                  <p><span className="text-xs font-semibold text-ink">Project: </span><span className="text-slate">{s.project}</span></p>
                  <p><span className="text-xs font-semibold text-ink">Checkpoint: </span><span className="text-slate">{s.assessment}</span></p>
                  {s.courseIds.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-ink">Courses</p>
                      <ul className="mt-1 space-y-0.5">
                        {s.courseIds.map((id) => byId.get(id)).filter(Boolean).map((c) => (
                          <li key={c!.id}><a href={c!.url} target="_blank" rel="noreferrer" className="link">{c!.title}</a> <span className="text-xs text-slate">{c!.pricing === "free" || c!.pricing === "free-audit" ? "free" : "paid"}</span></li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <Panel>
          <PanelTitle>Progress</PanelTitle>
          <Progress label="Items done" value={done} max={total} tone="gold" />
          <Field label="Hours per week" hint={`About ${Math.round(remainingHours)} h left, roughly ${weeks} weeks at this pace.`}>
            <Input type="number" min={1} max={80} value={state.hoursPerWeek} onChange={(e) => setState({ ...state, hoursPerWeek: Number(e.target.value) || 1 })} onBlur={() => save.mutate({ hoursPerWeek: state.hoursPerWeek })} />
          </Field>
          <div className="mt-4">
            <Field label="Target date"><Input type="date" value={state.goalDate ?? ""} onChange={(e) => { setState({ ...state, goalDate: e.target.value || null }); save.mutate({ goalDate: e.target.value || null }); }} /></Field>
          </div>
        </Panel>
        <Panel>
          <PanelTitle>Notes</PanelTitle>
          <Textarea rows={5} value={state.notes} onChange={(e) => setState({ ...state, notes: e.target.value })} onBlur={() => save.mutate({ notes: state.notes })} placeholder="What's working, what's hard, links to your work" />
          <p className="hint">Saved when you click away.</p>
        </Panel>
        {state.milestones.length > 0 && (
          <Panel>
            <PanelTitle>Milestones</PanelTitle>
            <ol className="list-decimal space-y-1 pl-4 text-sm text-ink">{state.milestones.map((m) => <li key={m}>{m}</li>)}</ol>
          </Panel>
        )}
        <Button variant="ghost" className="text-danger" onClick={() => confirmDelete() && remove.mutate()}><Trash2 className="h-4 w-4" /> Delete roadmap</Button>
      </aside>
    </div>
  );
}

const confirmDelete = () => window.confirm("Delete this roadmap and its progress?");
