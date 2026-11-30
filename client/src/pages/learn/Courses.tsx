import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Search } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { certLabel, pricingLabel, useCourses, useJourney, useSkills } from "@/lib/hooks";
import { cx } from "@/lib/format";
import type { Course } from "@/lib/types";
import { EmptyState, ErrorNote, Input, LoadingRows, PageHeader, Panel, PanelTitle, Select, Tabs } from "@/components/ui";

export default function Courses({ inApp = false }: { inApp?: boolean }) {
  const base = inApp ? "/app" : "";
  const { me } = useAuth();
  const [tab, setTab] = useState<"for-you" | "all">(inApp && me?.profile?.status !== "pre-admission" ? "for-you" : "all");
  const [f, setF] = useState({ q: "", pricing: "any", level: "", skill: "", certificate: "any" });
  const [picked, setPicked] = useState<string[]>([]);
  const courses = useCourses({ q: f.q || undefined, pricing: f.pricing, level: f.level || undefined, skill: f.skill || undefined, certificate: f.certificate });
  const { skills, name } = useSkills();
  const togglePick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));
  const all = useCourses({});
  const pickedCourses = (all.data?.results ?? []).filter((c) => picked.includes(c.id));

  return (
    <div className={cx(!inApp && "mx-auto max-w-6xl px-5 py-12")}>
      <PageHeader
        title="Courses"
        lead="Free and paid courses from official platform pages. We never guess a price: paid courses link to the live price on the platform."
        actions={inApp && <Tabs value={tab} onChange={setTab} options={[{ value: "for-you", label: "For you" }, { value: "all", label: "All courses" }]} />}
      />

      {tab === "for-you" && inApp ? (
        <ForYou base={base} onPick={togglePick} picked={picked} />
      ) : (
        <>
          <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate" />
              <Input className="pl-9" placeholder="Search by title, skill or platform" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label="Search courses" />
            </div>
            <Select value={f.pricing} onChange={(e) => setF({ ...f, pricing: e.target.value })} aria-label="Price">
              <option value="any">Free and paid</option>
              <option value="free">Free only</option>
              <option value="paid">Paid only</option>
            </Select>
            <Select value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })} aria-label="Skill">
              <option value="">Any skill</option>
              {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
            <Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} aria-label="Level">
              <option value="">Any level</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </div>
          {courses.isLoading && <LoadingRows rows={5} />}
          <ErrorNote error={courses.error} />
          {courses.data?.results.length === 0 && <EmptyState title="No courses match" body="Try a broader search or remove a filter." />}
          <ul className="divide-y divide-stone border-y border-stone">
            {courses.data?.results.map((c) => (
              <CourseRow key={c.id} c={c} base={base} skillName={name} picked={picked.includes(c.id)} onPick={() => togglePick(c.id)} pickDisabled={!picked.includes(c.id) && picked.length >= 3} />
            ))}
          </ul>
        </>
      )}

      {pickedCourses.length >= 2 && (
        <Panel className="mt-8" pad={false}>
          <div className="flex items-center justify-between px-6 pt-5">
            <PanelTitle>Course comparison</PanelTitle>
            <button className="text-sm text-slate hover:text-navy" onClick={() => setPicked([])}>Clear</button>
          </div>
          <div className="overflow-x-auto">
            <table className="table-base min-w-[600px]">
              <thead><tr><th className="w-40">Parameter</th>{pickedCourses.map((c) => <th key={c.id}>{c.title}</th>)}</tr></thead>
              <tbody>
                {([
                  ["Platform", (c: Course) => `${c.platform} (${c.provider})`],
                  ["Price", (c: Course) => `${pricingLabel(c)}. ${c.priceNote}`],
                  ["Certificate", certLabel],
                  ["Level", (c: Course) => c.level],
                  ["Skills covered", (c: Course) => c.skills.map(name).join(", ")],
                  ["Duration", (c: Course) => (c.durationHours ? `${c.durationHours} h` : "Self-paced; not stated")],
                  ["Language", (c: Course) => c.language],
                ] as [string, (c: Course) => string][]).map(([label, fn]) => (
                  <tr key={label}><td className="text-slate">{label}</td>{pickedCourses.map((c) => <td key={c.id}>{fn(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {picked.length === 1 && <p className="mt-4 text-sm text-slate">Pick one or two more courses to compare.</p>}
    </div>
  );
}

function CourseRow({ c, base, skillName, picked, onPick, pickDisabled }: { c: Course; base: string; skillName: (id: string) => string; picked?: boolean; onPick?: () => void; pickDisabled?: boolean }) {
  const free = c.pricing === "free" || c.pricing === "free-audit";
  return (
    <li className="grid gap-3 py-5 md:grid-cols-[1fr_auto]">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`${base}/courses/${c.id}`} className="font-semibold text-navy hover:text-teal">{c.title}</Link>
          <span className={free ? "chip-forest" : "chip-gold"}>{pricingLabel(c)}</span>
          <span className="chip-neutral">{certLabel(c)}</span>
        </div>
        <p className="mt-0.5 text-xs text-slate">{c.platform}, {c.provider}. {c.level[0].toUpperCase() + c.level.slice(1)}.</p>
        <p className="mt-1.5 max-w-prose text-sm text-ink">{c.description}</p>
        <p className="mt-1.5 text-xs text-slate">Skills: {c.skills.map(skillName).join(", ")}</p>
        {!free && <p className="mt-1 text-xs text-bronze">{c.priceNote}</p>}
      </div>
      <div className="flex items-start gap-2 md:flex-col md:items-end">
        <a href={c.url} target="_blank" rel="noreferrer" className="btn-outline btn-sm">Open course <ExternalLink className="h-3.5 w-3.5" /></a>
        {onPick && (
          <label className={cx("inline-flex items-center gap-2 text-xs text-slate", pickDisabled && "opacity-50")}>
            <input type="checkbox" className="accent-[#172B3A]" checked={picked} onChange={onPick} disabled={pickDisabled} /> Compare
          </label>
        )}
      </div>
    </li>
  );
}

function ForYou({ base, onPick, picked }: { base: string; onPick: (id: string) => void; picked: string[] }) {
  const j = useJourney();
  const { name } = useSkills();
  const { me } = useAuth();
  const budget = me?.profile?.financial.monthlyLearningBudget ?? 0;
  const groups = useMemo(() => j.data?.nextSkills ?? [], [j.data]);
  if (j.isLoading) return <LoadingRows rows={4} />;
  if (j.error) return <ErrorNote error={j.error} />;
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate">
        Based on your next skills for {j.data?.trackLabel.toLowerCase()}. Free courses come first{budget > 0 ? `; paid options are shown because your budget is ₹${budget}/month (check the live price against it)` : "; paid options are hidden because your learning budget is ₹0"}.
      </p>
      {groups.map((s) => (
        <Panel key={s.id}>
          <PanelTitle sub={`About ${s.estimatedHours} hours`}>{s.name}</PanelTitle>
          {s.courses.free.length + s.courses.paid.length === 0 ? (
            <p className="text-sm text-slate">No course in our catalogue covers this skill yet.</p>
          ) : (
            <ul className="divide-y divide-stone">
              {[...s.courses.free, ...s.courses.paid].map((c) => (
                <CourseRow key={c.id} c={c} base={base} skillName={name} picked={picked.includes(c.id)} onPick={() => onPick(c.id)} pickDisabled={!picked.includes(c.id) && picked.length >= 3} />
              ))}
            </ul>
          )}
          {s.courses.paid.length > 0 && s.courses.free.length > 0 && <p className="mt-2 text-xs text-slate">Free alternatives are listed above the paid ones.</p>}
        </Panel>
      ))}
    </div>
  );
}
