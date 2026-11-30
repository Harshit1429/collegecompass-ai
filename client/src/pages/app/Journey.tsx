import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { patch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useJourney } from "@/lib/hooks";
import { cx } from "@/lib/format";
import type { PlannedSkill } from "@/lib/types";
import { StageRail } from "@/components/StageRail";
import { Button, ErrorNote, LoadingRows, PageHeader, Panel, PanelTitle, Progress, Tabs } from "@/components/ui";

export default function Journey() {
  const { me } = useAuth();
  const j = useJourney(me?.profile?.status !== "pre-admission");
  const qc = useQueryClient();
  const mark = useMutation({ mutationFn: (v: { id: string; status: string }) => patch("/me/skills", v), onSuccess: () => qc.invalidateQueries() });
  const [filter, setFilter] = useState<"todo" | "all" | "completed">("todo");

  if (me?.profile?.status === "pre-admission") {
    return (
      <div>
        <PageHeader title="My journey" lead="You're in the Discover stage. Once you're admitted, this page becomes your semester-by-semester plan." />
        <Panel className="px-3 py-6"><StageRail current="discover" /></Panel>
        <div className="mt-6 flex gap-3"><Link to="/app/colleges" className="btn-primary">Find colleges</Link><Link to="/app/profile" className="btn-outline">I've been admitted</Link></div>
      </div>
    );
  }
  if (j.isLoading) return <LoadingRows rows={5} />;
  if (j.error || !j.data) return <ErrorNote error={j.error} />;
  const data = j.data;
  const skills = data.skills.filter((s) => (filter === "all" ? true : filter === "completed" ? s.status === "completed" : s.status !== "completed"));

  return (
    <div>
      <PageHeader
        title="My journey"
        lead={`Your ${data.trackLabel.toLowerCase()} plan, built from your year, the skills you know and ${data.timeline.hoursPerWeek} hours a week.`}
        actions={<Link to="/app/profile" className="btn-outline">Change goal or hours</Link>}
      />
      <Panel className="mb-6 px-3 py-6"><StageRail current={data.stage} /></Panel>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Panel>
          <PanelTitle sub="Skills packed into 16-week semesters at your weekly pace. Order follows prerequisites, then what matters most in your year.">Semester plan</PanelTitle>
          <ol className="relative space-y-6 border-l border-stone pl-6">
            {data.phases.map((p, i) => (
              <li key={p.label} className="relative">
                <span className={cx("absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2", i === 0 ? "border-brand bg-brand" : "border-stone bg-white")} />
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-ink">{p.label}{i === 0 && " (now)"}</p>
                  <p className="num text-xs text-slate">about {p.hours} h</p>
                </div>
                {p.beyondDegree && <p className="mt-0.5 text-xs text-warn">After your degree ends at this pace. Add weekly hours to finish sooner.</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.skills.map((s) => <span key={s.id} className="chip-neutral bg-white">{s.name}</span>)}
                </div>
              </li>
            ))}
          </ol>
          {data.phases.length === 0 && <p className="text-sm text-slate">You've completed every skill on this path. Pick a new direction in your profile.</p>}
        </Panel>
        <div className="space-y-6">
          <Panel>
            <PanelTitle>Progress</PanelTitle>
            <Progress label="Track skills completed" value={data.progress.trackSkillsCompleted} max={data.progress.trackSkillsTotal} tone="gold" />
            <p className="mt-3 text-xs text-slate">{data.progress.explanation}</p>
            <p className="mt-3 text-xs text-slate">{data.timeline.explanation}</p>
          </Panel>
          <Panel>
            <PanelTitle>Focus for your year</PanelTitle>
            <ul className="space-y-2 text-sm">{data.yearFocus.map((y) => <li key={y} className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand" />{y}</li>)}</ul>
          </Panel>
        </div>
      </div>

      <Panel className="mt-6">
        <PanelTitle action={<Tabs value={filter} onChange={setFilter} options={[{ value: "todo", label: "To do" }, { value: "completed", label: "Completed" }, { value: "all", label: "All" }]} />}>All skills on this path</PanelTitle>
        <ul className="divide-y divide-stone">
          {skills.map((s) => <SkillRow key={s.id} s={s} onMark={(status) => mark.mutate({ id: s.id, status })} busy={mark.isPending} />)}
        </ul>
      </Panel>
    </div>
  );
}

function SkillRow({ s, onMark, busy }: { s: PlannedSkill; onMark: (status: string) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const courses = [...s.courses.free, ...s.courses.paid];
  return (
    <li className="py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold text-ink">
            {s.status === "locked" && <Lock className="h-3.5 w-3.5 text-slate" aria-label="Locked" />}
            {s.name}
            {s.status === "completed" && <span className="chip-forest">Completed</span>}
            {s.status === "learning" && <span className="chip-gold">Learning</span>}
          </p>
          <p className="text-xs text-slate">
            About {s.estimatedHours} h. {s.status === "locked" ? `Needs ${s.missingPrerequisites.join(", ")} first.` : `${courses.length} course${courses.length === 1 ? "" : "s"} in our catalogue.`}
            {courses.length > 0 && <button className="ml-2 font-semibold text-brand" onClick={() => setOpen((o) => !o)}>{open ? "Hide courses" : "Show courses"}</button>}
          </p>
        </div>
        <div className="flex gap-2">
          {s.status === "completed" ? (
            <Button size="sm" variant="ghost" onClick={() => onMark("none")} disabled={busy}>Undo</Button>
          ) : (
            <>
              {s.status !== "learning" && <Button size="sm" variant="outline" onClick={() => onMark("learning")} disabled={busy}>Start</Button>}
              <Button size="sm" variant="accent" onClick={() => onMark("completed")} disabled={busy}>Mark done</Button>
            </>
          )}
        </div>
      </div>
      {open && (
        <ul className="mt-2 space-y-1 pl-1 text-sm">
          {courses.map((c) => (
            <li key={c.id}>
              <a href={c.url} target="_blank" rel="noreferrer" className="link">{c.title}</a>
              <span className="ml-2 text-xs text-slate">{c.platform}, {c.pricing === "free" || c.pricing === "free-audit" ? "free" : "paid"}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
