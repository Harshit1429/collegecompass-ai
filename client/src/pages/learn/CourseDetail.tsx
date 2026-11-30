import { Link, useParams } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { certLabel, pricingLabel, useCourses, useSkills } from "@/lib/hooks";
import { dateShort } from "@/lib/format";
import { ErrorNote, LoadingRows, Panel } from "@/components/ui";

export default function CourseDetail({ inApp = false }: { inApp?: boolean }) {
  const { id } = useParams();
  const base = inApp ? "/app" : "";
  const q = useCourses({});
  const { name } = useSkills();
  const c = q.data?.results.find((x) => x.id === id);
  const wrap = inApp ? "" : "mx-auto max-w-4xl px-5 py-12";
  if (q.isLoading) return <div className={wrap}><LoadingRows /></div>;
  if (!c) return <div className={wrap}><ErrorNote error={q.error ?? new Error("Course not found")} /></div>;
  const alternatives = (q.data?.results ?? []).filter((x) => x.id !== c.id && x.skills.some((s) => c.skills.includes(s)) && (x.pricing === "free" || x.pricing === "free-audit")).slice(0, 4);
  return (
    <div className={wrap}>
      <nav className="mb-4 text-sm text-slate"><Link to={`${base}/courses`} className="hover:text-navy">Courses</Link> / <span className="text-navy">{c.title}</span></nav>
      <h1 className="text-[2.2rem] font-medium leading-tight">{c.title}</h1>
      <p className="mt-2 text-slate">{c.platform}, {c.provider}</p>
      <div className="mt-8 grid gap-6 md:grid-cols-[1fr_300px]">
        <Panel>
          <p className="max-w-prose">{c.description}</p>
          <dl className="mt-6 divide-y divide-stone text-sm">
            {[
              ["Skills covered", c.skills.map(name).join(", ")],
              ["Level", c.level],
              ["Duration", c.durationHours ? `${c.durationHours} hours` : "Self-paced; duration not stated on our record"],
              ["Language", c.language],
              ["Price", `${pricingLabel(c)}. ${c.priceNote}`],
              ["Certificate", certLabel(c)],
              ["Prerequisites", "See the course page"],
              ["Verification", c.verification.status === "curated" ? "Curated from the official platform page; link not yet re-verified" : `Verified ${dateShort(c.verification.lastVerifiedAt)}`],
            ].map(([k, v]) => (
              <div key={k} className="grid gap-1 py-3 sm:grid-cols-[140px_1fr]"><dt className="text-slate">{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        </Panel>
        <div className="space-y-4">
          <a href={c.url} target="_blank" rel="noreferrer" className="btn-primary w-full">Go to the official page <ExternalLink className="h-4 w-4" /></a>
          {alternatives.length > 0 && (
            <Panel>
              <p className="text-sm font-semibold text-navy">Free alternatives</p>
              <ul className="mt-3 space-y-2 text-sm">
                {alternatives.map((a) => <li key={a.id}><Link className="link" to={`${base}/courses/${a.id}`}>{a.title}</Link><p className="text-xs text-slate">{a.platform}</p></li>)}
              </ul>
            </Panel>
          )}
          <p className="text-xs text-slate">No course guarantees a job. Use courses alongside projects and practice.</p>
        </div>
      </div>
    </div>
  );
}
