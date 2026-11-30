import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenCheck, CalendarClock, CheckCircle2, Clock3, ExternalLink, Send, Sparkles } from "lucide-react";
import { get, patch, post } from "@/lib/api";
import { dateShort, inr } from "@/lib/format";
import type { CollegeSummary, Opportunity, PlannedSkill } from "@/lib/types";
import { StageRail } from "@/components/StageRail";
import { Button, EmptyState, ErrorNote, LoadingRows, Panel, PanelTitle, Progress } from "@/components/ui";
import { useSkills } from "@/lib/hooks";

interface Dash {
  needsOnboarding?: boolean;
  stage: string;
  stageCopy: { title: string; focus: string };
  profile: { name: string; status: string; academic: { degree?: string; currentYear?: number | null; currentSemester?: number | null; targetCourse?: string; class12Percent?: number | null }; career: { targetTrack?: string }; availability: { hoursPerWeek: number } };
  deadlines: { label: string; date: string; kind: string; route: string }[];
  savedColleges: CollegeSummary[];
  counts: Record<string, number>;
  admissions?: { id: string; collegeName: string; done: number; total: number }[];
  journey?: { trackLabel: string; yearFocus: string[]; nextSkills: PlannedSkill[]; progress: { trackSkillsCompleted: number; trackSkillsTotal: number; explanation: string }; timeline: { explanation: string; totalHours: number; weeks: number }; phases: { label: string; hours: number; beyondDegree: boolean; skills: { id: string; name: string; hours: number }[] }[]; categoryProgress: { category: string; completed: number; total: number }[] };
  roadmaps?: { id: string; goal: string; done: number; total: number }[];
  projects?: { id: string; title: string; status: string; done: number; total: number }[];
  applicationsByStage?: Record<string, number>;
  opportunities?: (Opportunity & { matched: number })[];
  dsa?: { done: number; inProgress: number };
}

const CAT: Record<string, string> = { foundation: "Foundations", "core-cs": "Core CS", web: "Web", mobile: "Mobile", data: "Data", cloud: "Cloud", security: "Security", career: "Career readiness", soft: "Communication" };

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

export default function Dashboard() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => get<Dash>("/me/dashboard") });
  if (q.isLoading) return <LoadingRows rows={5} />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const d = q.data;
  const a = d.profile.academic;
  const status =
    d.profile.status === "pre-admission"
      ? `Applying for ${a.targetCourse ?? "BCA"}${a.class12Percent ? `, ${a.class12Percent}% in Class 12` : ""}`
      : d.profile.status === "graduate"
        ? `${a.degree ?? "Graduate"}, graduated`
        : `${a.degree ?? ""} year ${a.currentYear ?? "?"}, semester ${a.currentSemester ?? "?"}`;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm text-slate">{status}</p>
        <h1 className="mt-1 text-[2.2rem] font-bold leading-tight">{greeting()}, {d.profile.name.split(" ")[0]}.</h1>
        <p className="mt-1 max-w-prose text-slate">{d.stageCopy.focus}</p>
        <div className="panel mt-6 px-3 py-5">
          <StageRail current={d.stage} compact />
        </div>
      </header>
      {d.stage === "discover" || d.stage === "enroll" ? <ApplicantView d={d} /> : <StudentView d={d} />}
    </div>
  );
}

function Deadlines({ d }: { d: Dash }) {
  return (
    <Panel>
      <PanelTitle sub="From your admission, application and project trackers.">Upcoming dates</PanelTitle>
      {d.deadlines.length === 0 ? (
        <p className="text-sm text-slate">Nothing scheduled. Add due dates to tracker steps and they'll appear here.</p>
      ) : (
        <ul className="space-y-3">
          {d.deadlines.map((x, i) => (
            <li key={i} className="flex items-start gap-3 text-sm">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
              <Link to={x.route} className="flex-1 hover:text-brand">{x.label}</Link>
              <span className="num shrink-0 text-xs text-slate">{dateShort(x.date)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ApplicantView({ d }: { d: Dash }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <Panel>
          <PanelTitle sub="Start here: rank colleges against your marks and budget.">Find your college</PanelTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["/app/course-finder", "Choose a course", "Not sure between BCA, BTech, BSc or BBA? Start here"],
              ["/app/colleges", "Rank my matches", "Scored against your budget and Class 12 marks"],
              ["/app/compare", "Compare colleges", "Fees, packages and accreditation side by side"],
              ["/app/finance", "Plan the cost", "Year-by-year cost with scholarship adjustment"],
            ].map(([to, t, s]) => (
              <Link key={to} to={to} className="rounded-md border border-stone p-4 transition-colors hover:border-brand">
                <p className="font-semibold text-ink">{t}</p>
                <p className="mt-1 text-xs text-slate">{s}</p>
              </Link>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelTitle action={<Link to="/app/colleges" className="text-sm text-brand">Browse</Link>}>Saved colleges</PanelTitle>
          {d.savedColleges.length === 0 ? (
            <EmptyState title="No saved colleges yet" body="Open a college and choose Save to keep it here." />
          ) : (
            <table className="table-base">
              <thead><tr><th>College</th><th className="text-right">Fee</th><th className="text-right">Median</th></tr></thead>
              <tbody>
                {d.savedColleges.map((c) => (
                  <tr key={c.id}><td><Link className="font-semibold text-ink hover:text-brand" to={`/app/colleges/${c.slug}`}>{c.name}</Link></td><td className="num text-right">{inr(c.programmeFee)}</td><td className="num text-right">{c.medianLPA ? `₹${c.medianLPA} LPA` : "—"}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
      <div className="space-y-6">
        <Panel>
          <PanelTitle action={<Link to="/app/admission" className="text-sm text-brand">Manage</Link>}>Admission progress</PanelTitle>
          {!d.admissions?.length ? (
            <p className="text-sm text-slate">Start an admission checklist for a college you're applying to.</p>
          ) : (
            <div className="space-y-4">{d.admissions.map((t) => <Progress key={t.id} label={t.collegeName} value={t.done} max={t.total} />)}</div>
          )}
        </Panel>
        <Deadlines d={d} />
        <Panel className="bg-parchment/50">
          <p className="text-sm text-ink">Once you're admitted, switch your stage to <span className="font-semibold">Studying</span> in your profile. CollegeCompass will become your semester-by-semester skill planner.</p>
          <Link to="/app/profile" className="btn-outline btn-sm mt-3">Update profile</Link>
        </Panel>
      </div>
    </div>
  );
}

function StudentView({ d }: { d: Dash }) {
  const j = d.journey!;
  const qc = useQueryClient();
  const { name } = useSkills();
  const mark = useMutation({ mutationFn: (v: { id: string; status: string }) => patch("/me/skills", v), onSuccess: () => qc.invalidateQueries() });
  const insight = useMutation({ mutationFn: () => post<{ insight: { headline: string; currentSkillAnalysis: string; thisSemesterFocus: { skillId: string; why: string; weeklyPlan: string }[]; projectIdea: { title: string; why: string }; internshipReadiness: string; watchOuts: string[] }; courses: { id: string; title: string; url: string; platform: string }[] }>("/me/journey/insight") });
  const apps = d.applicationsByStage ?? {};
  const appTotal = Object.values(apps).reduce((s, n) => s + n, 0);

  const tiles = [
    { label: "Skills completed", value: j.progress.trackSkillsCompleted, sub: `of ${j.progress.trackSkillsTotal} on your path`, icon: CheckCircle2, cls: "bg-brand-50 text-brand" },
    { label: "Learning now", value: j.nextSkills.filter((s) => s.status === "learning").length, sub: "skills in progress", icon: BookOpenCheck, cls: "bg-warn-50 text-warn" },
    { label: "Hours planned", value: j.timeline.totalHours, sub: `at ${d.profile.availability.hoursPerWeek} h a week`, icon: Clock3, cls: "bg-success-50 text-success" },
    { label: "Applications", value: appTotal, sub: d.deadlines.length ? `${d.deadlines.length} upcoming dates` : "none tracked yet", icon: Send, cls: "bg-danger-50 text-danger" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="panel flex items-center gap-4 p-5">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${t.cls}`}><t.icon className="h-5 w-5" /></span>
            <div>
              <p className="num text-2xl font-extrabold leading-none text-ink">{t.value.toLocaleString("en-IN")}</p>
              <p className="mt-1 text-xs font-semibold text-ink">{t.label}</p>
              <p className="text-2xs text-slate">{t.sub}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Panel>
          <PanelTitle sub={`Next steps on your ${j.trackLabel.toLowerCase()} path, in prerequisite order.`} action={<Link to="/app/journey" className="text-sm text-brand">Full plan</Link>}>Learn next</PanelTitle>
          <ul className="divide-y divide-stone">
            {j.nextSkills.map((s) => {
              const course = s.courses.free[0] ?? s.courses.paid[0];
              return (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="font-semibold text-ink">{s.name} {s.status === "learning" && <span className="chip-gold ml-1">Learning</span>}</p>
                    <p className="text-xs text-slate">
                      About {s.estimatedHours} h{course && <>. Start with <a href={course.url} target="_blank" rel="noreferrer" className="link">{course.title}</a> ({course.pricing === "free" || course.pricing === "free-audit" ? "free" : "paid"})</>}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {s.status !== "learning" && <Button size="sm" variant="outline" onClick={() => mark.mutate({ id: s.id, status: "learning" })}>Start</Button>}
                    <Button size="sm" variant="accent" onClick={() => mark.mutate({ id: s.id, status: "completed" })}>Done</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel>
          <PanelTitle sub={j.progress.explanation}>Skill progress</PanelTitle>
          <Progress label={j.trackLabel} value={j.progress.trackSkillsCompleted} max={j.progress.trackSkillsTotal} tone="gold" />
          <div className="mt-5 space-y-3">
            {j.categoryProgress.filter((c) => c.total > 0).map((c) => <Progress key={c.category} label={CAT[c.category] ?? c.category} value={c.completed} max={c.total} />)}
          </div>
          <p className="mt-4 text-xs text-slate">{j.timeline.explanation}</p>
        </Panel>
      </div>

      <Panel className="border-brand/20">
        <PanelTitle sub="Personal advice from AI, grounded in your profile, plan and our course catalogue." action={<Button size="sm" onClick={() => insight.mutate()} loading={insight.isPending}><Sparkles className="h-3.5 w-3.5" /> {insight.data ? "Refresh" : "Get advice"}</Button>}>
          Your mentor's view
        </PanelTitle>
        <ErrorNote error={insight.error} />
        {!insight.data && !insight.error && <p className="text-sm text-slate">Get a short analysis of where you stand, what to focus on this semester and one project to build.</p>}
        {insight.data && (
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="text-lg leading-snug text-ink">{insight.data.insight.headline}</p>
              <p className="mt-2 text-sm">{insight.data.insight.currentSkillAnalysis}</p>
              <p className="mt-3 text-sm"><span className="font-semibold">Internships:</span> {insight.data.insight.internshipReadiness}</p>
              {insight.data.insight.watchOuts.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-warn">{insight.data.insight.watchOuts.map((w) => <li key={w}>{w}</li>)}</ul>}
            </div>
            <div className="space-y-3">
              {insight.data.insight.thisSemesterFocus.map((f) => (
                <div key={f.skillId} className="text-sm"><p className="font-semibold text-ink">{name(f.skillId)}</p><p className="text-slate">{f.why}</p><p className="text-xs text-brand">{f.weeklyPlan}</p></div>
              ))}
              <div className="rounded bg-parchment/70 p-3 text-sm"><span className="font-semibold">Project: {insight.data.insight.projectIdea.title}.</span> {insight.data.insight.projectIdea.why}</div>
              {insight.data.courses.length > 0 && <p className="text-xs">Courses: {insight.data.courses.map((c, i) => <span key={c.id}>{i > 0 && ", "}<a className="link" href={c.url} target="_blank" rel="noreferrer">{c.title}</a></span>)}</p>}
            </div>
          </div>
        )}
      </Panel>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel>
          <PanelTitle sub="Typical focus for your year.">This year</PanelTitle>
          <ul className="space-y-2 text-sm">{j.yearFocus.map((y) => <li key={y} className="flex gap-2.5"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-brand" />{y}</li>)}</ul>
          {j.phases[0] && <p className="mt-4 border-t border-stone pt-3 text-xs text-slate">{j.phases[0].label} plan: {j.phases[0].skills.map((s) => s.name).join(", ")}.</p>}
        </Panel>
        <Deadlines d={d} />
        <Panel>
          <PanelTitle action={<Link to="/app/opportunities" className="text-sm text-brand">All</Link>}>Openings for you</PanelTitle>
          {!d.opportunities?.length ? (
            <p className="text-sm text-slate">No openings fetched yet. Search internships to pull live listings from Google Jobs.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {d.opportunities.map((o) => (
                <li key={o.id}>
                  <a href={o.applyLinks[0]?.link} target="_blank" rel="noreferrer" className="font-semibold text-ink hover:text-brand">{o.title} <ExternalLink className="inline h-3 w-3" /></a>
                  <p className="text-xs text-slate">{o.company}, {o.location}. {o.matched} of {o.skillsDetected.length} listed skills match yours.</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel>
          <PanelTitle action={<Link to="/app/roadmap" className="text-sm text-brand">Open</Link>}>Roadmaps</PanelTitle>
          {!d.roadmaps?.length ? <p className="text-sm text-slate">Generate a roadmap for any goal, like "become a Flutter developer".</p> : <div className="space-y-4">{d.roadmaps.map((r) => <Progress key={r.id} label={r.goal} value={r.done} max={r.total} />)}</div>}
        </Panel>
        <Panel>
          <PanelTitle action={<Link to="/app/projects" className="text-sm text-brand">Open</Link>}>Projects</PanelTitle>
          {!d.projects?.length ? <p className="text-sm text-slate">Pick a project at your level and track its milestones.</p> : <div className="space-y-4">{d.projects.map((p) => <Progress key={p.id} label={p.title} value={p.done} max={p.total || 1} tone="teal" />)}</div>}
        </Panel>
        <Panel>
          <PanelTitle action={<Link to="/app/placement" className="text-sm text-brand">Open</Link>}>Placement preparation</PanelTitle>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-xs text-slate">DSA topics done</dt><dd className="num text-xl font-semibold text-ink">{d.dsa?.done ?? 0}</dd></div>
            <div><dt className="text-xs text-slate">Applications</dt><dd className="num text-xl font-semibold text-ink">{appTotal}</dd></div>
          </dl>
          {appTotal > 0 && <p className="mt-3 text-xs text-slate">{Object.entries(apps).map(([k, v]) => `${v} ${k}`).join(", ")}</p>}
        </Panel>
      </div>
    </div>
  );
}
