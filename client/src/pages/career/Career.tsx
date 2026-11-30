import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ExternalLink, Sparkles } from "lucide-react";
import { get, post } from "@/lib/api";
import { cx } from "@/lib/format";
import { Button, ErrorNote, Input, LoadingRows, PageHeader, Panel, PanelTitle, Progress, Tabs } from "@/components/ui";

interface Path {
  id: string; title: string; kind: "job" | "higher-education"; summary: string; requiredSkills: string[]; entryRoles: string[]; responsibilities: string[];
  certifications: { name: string; provider: string; url: string }[]; furtherEducation: string[]; portfolioProjects: string[]; salaryNote: string;
  coverage: number; haveSkills: string[]; missingSkills: { id: string; name: string }[]; courses: { id: string; title: string; pricing: string; url: string; platform: string }[];
}
interface Guidance { summary: string; paths: { careerPathId: string; alignment: string; why: string; gaps: string[]; firstThreeSteps: string[] }[]; higherEducationAdvice: string; caveats: string[] }

export default function Career() {
  const [tab, setTab] = useState<"job" | "higher-education">("job");
  const q = useQuery({ queryKey: ["career-paths"], queryFn: () => get<{ results: Path[] }>("/career/paths") });
  const [question, setQuestion] = useState("");
  const g = useMutation({ mutationFn: () => post<{ guidance: Guidance }>("/career/guidance", { question }) });
  const paths = (q.data?.results ?? []).filter((p) => p.kind === tab).sort((a, b) => b.coverage - a.coverage);
  const titles = new Map((q.data?.results ?? []).map((p) => [p.id, p.title]));

  return (
    <div>
      <PageHeader title="Career and higher education" lead="Compare where your degree can take you by the skills you already have. Coverage is the share of a path's core skills you've marked complete." actions={<Tabs value={tab} onChange={setTab} options={[{ value: "job", label: "Careers" }, { value: "higher-education", label: "Higher education" }]} />} />

      <Panel className="mb-6 border-brand/20">
        <PanelTitle sub="AI compares paths against your interests and goals. Coverage numbers are calculated, not generated.">
          <span className="inline-flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand" /> Ask for guidance</span>
        </PanelTitle>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); g.mutate(); }}>
          <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Should I pursue MCA after BCA, or start working?" aria-label="Your question" />
          <Button type="submit" loading={g.isPending}>Get guidance</Button>
        </form>
        <ErrorNote error={g.error} className="mt-3" />
        {g.data && (
          <div className="mt-5 space-y-4">
            <p className="max-w-prose text-[1.05rem] leading-relaxed">{g.data.guidance.summary}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {g.data.guidance.paths.map((p) => (
                <div key={p.careerPathId} className="rounded border border-stone p-4 text-sm">
                  <div className="flex items-center justify-between gap-2"><p className="font-semibold text-ink">{titles.get(p.careerPathId)}</p><span className={cx("chip", p.alignment === "strong" ? "chip-forest" : p.alignment === "moderate" ? "chip-gold" : "chip-neutral")}>{p.alignment} fit</span></div>
                  <p className="mt-1.5">{p.why}</p>
                  {p.gaps.length > 0 && <p className="mt-1.5 text-xs text-warn">Gaps: {p.gaps.join(", ")}</p>}
                  <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-xs text-slate">{p.firstThreeSteps.map((s) => <li key={s}>{s}</li>)}</ol>
                </div>
              ))}
            </div>
            <p className="text-sm"><span className="font-semibold">Higher education:</span> {g.data.guidance.higherEducationAdvice}</p>
            {g.data.guidance.caveats.length > 0 && <p className="text-xs text-slate">{g.data.guidance.caveats.join(" ")}</p>}
          </div>
        )}
      </Panel>

      {q.isLoading && <LoadingRows rows={4} />}
      <ErrorNote error={q.error} />
      <div className="space-y-4">
        {paths.map((p) => (
          <Panel key={p.id}>
            <div className="grid gap-6 md:grid-cols-[1fr_260px]">
              <div>
                <h2 className="text-2xl">{p.title}</h2>
                <p className="mt-1 max-w-prose text-sm">{p.summary}</p>
                {p.entryRoles.length > 0 && <p className="mt-3 text-sm"><span className="font-semibold text-ink">Entry roles:</span> {p.entryRoles.join(", ")}</p>}
                {p.responsibilities.length > 0 && <p className="mt-1 text-sm"><span className="font-semibold text-ink">Day to day:</span> {p.responsibilities.join("; ")}</p>}
                {p.furtherEducation.length > 0 && <p className="mt-1 text-sm"><span className="font-semibold text-ink">{p.kind === "job" ? "Further education" : "Admission"}:</span> {p.furtherEducation.join("; ")}</p>}
                {p.portfolioProjects.length > 0 && <p className="mt-1 text-sm"><span className="font-semibold text-ink">Portfolio ideas:</span> {p.portfolioProjects.join(", ")}</p>}
                {p.certifications.length > 0 && (
                  <p className="mt-1 text-sm"><span className="font-semibold text-ink">Certifications:</span>{" "}
                    {p.certifications.map((c, i) => <span key={c.url}>{i > 0 && ", "}<a href={c.url} className="link" target="_blank" rel="noreferrer">{c.name}</a></span>)}
                  </p>
                )}
                <p className="mt-3 text-xs text-slate">{p.salaryNote}</p>
              </div>
              <div className="space-y-4">
                <Progress label="Skill coverage" value={p.haveSkills.length} max={p.requiredSkills.length} tone="gold" />
                {p.missingSkills.length > 0 && <p className="text-xs"><span className="font-semibold text-ink">To learn:</span> {p.missingSkills.map((s) => s.name).join(", ")}</p>}
                {p.courses.length > 0 && (
                  <ul className="space-y-1 text-xs">
                    {p.courses.map((c) => <li key={c.id}><a href={c.url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1">{c.title} <ExternalLink className="h-3 w-3" /></a> <span className="text-slate">{c.pricing === "free" || c.pricing === "free-audit" ? "free" : "paid"}</span></li>)}
                  </ul>
                )}
              </div>
            </div>
          </Panel>
        ))}
      </div>
      {tab === "higher-education" && <p className="mt-4 text-sm text-slate">Looking for postgraduate colleges? Browse <Link className="link" to="/app/colleges?course=MCA">MCA colleges</Link> or <Link className="link" to="/app/colleges?course=MBA">MBA colleges</Link> with fees, cut-offs and placements.</p>}
    </div>
  );
}
