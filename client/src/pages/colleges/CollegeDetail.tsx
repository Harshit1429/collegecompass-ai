import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bookmark, ExternalLink, MessageSquare } from "lucide-react";
import { CollegeReviews } from "@/components/CollegeReviews";
import { NearbyColleges } from "@/components/NearbyColleges";

const pathOf = (u: string) => {
  try {
    return new URL(u).pathname.slice(0, 48);
  } catch {
    return "";
  }
};
import { get, post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCompare } from "@/lib/compare";
import { dateShort, inr } from "@/lib/format";
import type { College, CollegeSummary, Fact, ResolvedFact } from "@/lib/types";
import { Button, ErrorNote, LoadingRows, Panel, PanelTitle, Textarea } from "@/components/ui";
import { FactValue, SourceLegend } from "@/components/Provenance";

interface Detail {
  enriching?: boolean;
  college: College;
  course: string | null;
  summary: CollegeSummary;
  resolved: Record<"programmeFee" | "hostelAnnual" | "medianLPA" | "averageLPA" | "highestLPA" | "accreditation" | "establishedYear" | "minClass12Percent" | "seats", ResolvedFact<any>>;
}

export default function CollegeDetail({ inApp = false }: { inApp?: boolean }) {
  const { slug } = useParams();
  const base = inApp ? "/app" : "";
  const [sp, setSp] = useSearchParams();
  const wanted = sp.get("course") ?? undefined;
  const q = useQuery({ queryKey: ["college", slug, wanted], queryFn: () => get<Detail>(`/colleges/${slug}`, wanted ? { course: wanted } : undefined), placeholderData: (p) => p, refetchInterval: (query) => (query.state.data?.enriching && query.state.dataUpdateCount < 20 ? 3000 : false) });
  const compare = useCompare();
  const { signedIn } = useAuth();
  const qc = useQueryClient();
  const save = useMutation({ mutationFn: () => post("/saved", { type: "college", refId: q.data!.college.id }), onSuccess: () => qc.invalidateQueries({ queryKey: ["dashboard"] }) });

  if (q.isLoading) return <div className={inApp ? "" : "mx-auto max-w-6xl px-5 py-12"}><LoadingRows rows={5} /></div>;
  if (q.error || !q.data) return <div className={inApp ? "" : "mx-auto max-w-6xl px-5 py-12"}><ErrorNote error={q.error} /></div>;
  const { college: c, resolved: r, summary } = q.data;
  const course = c.courses.find((x) => x.name === q.data.course) ?? c.courses[0];

  const missing = [
    ["programme fee", r.programmeFee],
    ["hostel fee", r.hostelAnnual],
    ["median package", r.medianLPA],
    ["average package", r.averageLPA],
    ["highest package", r.highestLPA],
    ["accreditation", r.accreditation],
    ["minimum Class 12 %", r.minClass12Percent],
  ].filter(([, f]) => (f as ResolvedFact<unknown>).value === null).map(([k]) => k as string);

  const sources = collectSources(c);

  return (
    <div className={inApp ? "" : "mx-auto max-w-6xl px-5 py-12"}>
      <nav className="mb-4 text-sm text-slate">
        <Link to={`${base}/colleges`} className="hover:text-ink">Colleges</Link> <span aria-hidden>/</span> <span className="text-ink">{c.shortName ?? c.name}</span>
      </nav>
      <header className="mb-8 flex flex-col gap-5 border-b border-stone pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[2.3rem] font-bold leading-tight">{c.name}</h1>
          <p className="mt-2 text-slate">
            {c.city}, {c.state}. {c.ownership === "government" ? "Government" : "Private"} {c.institutionType === "university" ? "university" : `college${c.affiliation ? ` affiliated to ${c.affiliation}` : ""}`}
            {c.womenOnly ? ". Women only" : ""}.
          </p>
          <p className="mt-2 text-xs text-slate">
            {c.dataStatus === "verified" ? "Verified" : [c.dataStatus === "seeded-research" ? "Researched from public portals" : "Read from the college's own web pages", c.enrichment?.status === "enriched" ? "completed with AI web research" : null].filter(Boolean).join(", ")}. Updated {dateShort(c.updatedAt)}. Every figure links to its source.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.website ? (
            <a href={c.website} target="_blank" rel="noreferrer" className="btn-outline">
              Official website <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            null
          )}
          <Button variant={compare.has(c.id) ? "accent" : "outline"} onClick={() => compare.toggle(c.id)} disabled={!compare.has(c.id) && compare.full}>
            {compare.has(c.id) ? "In comparison" : "Add to compare"}
          </Button>
          {signedIn && (
            <Button variant="outline" onClick={() => save.mutate()} loading={save.isPending} disabled={save.isSuccess}>
              <Bookmark className="h-4 w-4" /> {save.isSuccess ? "Saved" : "Save"}
            </Button>
          )}
        </div>
      </header>

      {q.data.enriching && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-lavender bg-parchment px-4 py-3 text-sm text-ink" role="status">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden />
          Looking up the latest fees, cut-offs and placements for this college on the web. Figures fill in here in a few seconds, each with its source.
        </div>
      )}
      {c.courses.length > 1 && (
        <div className="mb-6 flex flex-wrap items-center gap-2" role="tablist" aria-label="Programme">
          <span className="mr-1 text-sm text-slate">Programme:</span>
          {c.courses.map((x) => (
            <button key={x.name} role="tab" aria-selected={x.name === course?.name} onClick={() => setSp({ course: x.name }, { replace: true })}
              className={x.name === course?.name ? "chip-navy px-3 py-1 text-[13px]" : "chip-neutral px-3 py-1 text-[13px] hover:text-ink"}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Panel>
            <PanelTitle sub="Click the marker next to a figure to see its sources.">Costs and outcomes for {course?.name ?? "BCA"}</PanelTitle>
            <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-3">
              <Stat label="Programme fee" sub={`${course?.durationYears ?? 3} years`}><FactValue fact={r.programmeFee} format={(v: number) => inr(v)} /></Stat>
              <Stat label="Hostel per year"><FactValue fact={r.hostelAnnual} format={(v: number) => inr(v)} /></Stat>
              <Stat label="Minimum Class 12"><FactValue fact={r.minClass12Percent} format={(v: number) => `${v}%`} empty={q.data.enriching ? "Researching…" : "Not available"} /></Stat>
              <Stat label="Median package"><FactValue fact={r.medianLPA} format={(v: number) => `₹${v} LPA`} empty={q.data.enriching ? "Researching…" : "Not available"} /></Stat>
              <Stat label="Average package"><FactValue fact={r.averageLPA} format={(v: number) => `₹${v} LPA`} empty={q.data.enriching ? "Researching…" : "Not available"} /></Stat>
              <Stat label="Highest package"><FactValue fact={r.highestLPA} format={(v: number) => `₹${v} LPA`} empty={q.data.enriching ? "Researching…" : "Not available"} /></Stat>
            </dl>
            {c.placements?.scope && (
              <p className="mt-6 rounded bg-parchment/70 px-3 py-2 text-xs text-ink">
                <span className="font-semibold">Placement scope:</span> {c.placements.scope}. Average, median and highest packages measure different things: the median is the middle student, the highest is one student.
              </p>
            )}
            <div className="mt-5"><SourceLegend /></div>
          </Panel>

          <Panel>
            <PanelTitle>Programme details</PanelTitle>
            <dl className="divide-y divide-stone text-sm">
              <Row label="Duration">{course?.durationYears ?? "—"} years ({(course?.durationYears ?? 3) * 2} semesters)</Row>
              <Row label="Specialisations">{course?.specializations?.length ? course.specializations.join(", ") : <span className="text-slate-300">Not listed</span>}</Row>
              <Row label="Eligibility">{factText(course?.eligibility)}</Row>
              <Row label="Admission mode">{factText(course?.admissionMode)}</Row>
              <Row label="Entrance exams">{course?.entranceExams?.length ? course.entranceExams.join(", ") : <span className="text-slate-300">None listed in our sources</span>}</Row>
              <Row label="Seats"><FactValue fact={r.seats} format={(v: number) => String(v)} /></Row>
              <Row label="Accreditation"><FactValue fact={r.accreditation} format={(v: string) => v} empty="Not listed" /></Row>
              <Row label="Established"><FactValue fact={r.establishedYear} format={(v: number) => String(v)} empty="Not listed" /></Row>
              {c.recruiters?.[0] && <Row label="Recruiters">{c.recruiters[0].value.join(", ")} <span className="text-xs text-slate">({c.recruiters[0].note ?? c.recruiters[0].sourceName})</span></Row>}
            </dl>
          </Panel>

          {missing.length > 0 && (
            <Panel className="bg-stone-50/60">
              <p className="text-sm text-ink">
                <span className="font-semibold text-ink">Not in our sources yet:</span> {missing.join(", ")}. We show these as missing rather than estimating them. Check the official website before you decide.
              </p>
            </Panel>
          )}
          <CollegeReviews collegeId={c.id} collegeName={c.name} courses={c.courses.map((x) => x.name)} base={base} />
        </div>

        <aside className="space-y-6">
          {inApp ? <AskAdmission collegeId={c.id} /> : (
            <Panel>
              <PanelTitle>Questions about admission?</PanelTitle>
              <p className="text-sm text-slate">Sign in to ask the admission assistant about {c.shortName ?? c.name} and track your application steps.</p>
              <Link to="/register" className="btn-primary mt-4 w-full">Create a free account</Link>
            </Panel>
          )}
          <NearbyColleges collegeId={c.id} course={course?.name} base={base} />
          <Panel>
            <PanelTitle>Sources ({sources.length})</PanelTitle>
            <ul className="space-y-2.5 text-sm">
              {sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noreferrer" className="link break-all">{s.name}</a>
                  <p className="text-xs text-slate">{s.category === "official" ? "Official" : "Third-party"}, {s.count} value{s.count > 1 ? "s" : ""}. <span className="break-all">{pathOf(s.url)}</span></p>
                </li>
              ))}
            </ul>
          </Panel>
          {summary.conflicts.length > 0 && (
            <Panel className="border-danger/30">
              <p className="text-sm text-danger"><span className="font-semibold">Sources disagree</span> on the {summary.conflicts.join(" and ")}. Open the markers above to compare them.</p>
            </Panel>
          )}
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, sub, children }: { label: string; sub?: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate">{label}{sub && <span className="ml-1 text-slate-300">{sub}</span>}</dt>
      <dd className="mt-1 text-xl font-semibold text-ink">{children}</dd>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]">
      <dt className="text-slate">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function factText(list?: Fact<string>[]) {
  if (!list?.length) return <span className="text-slate-300">Not listed</span>;
  return (
    <span>
      {list[0].value} <a className="link text-xs" href={list[0].sourceUrl} target="_blank" rel="noreferrer">({list[0].sourceName})</a>
    </span>
  );
}

function collectSources(c: College) {
  const map = new Map<string, { url: string; name: string; category: string; count: number }>();
  const visit = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === "object") {
      const f = v as Partial<Fact<unknown>>;
      if (f.sourceUrl && f.sourceName) {
        const e = map.get(f.sourceUrl) ?? { url: f.sourceUrl, name: f.sourceName, category: f.sourceCategory ?? "aggregator", count: 0 };
        e.count++;
        map.set(f.sourceUrl, e);
      } else Object.values(v).forEach(visit);
    }
  };
  visit(c);
  return [...map.values()].sort((a, b) => b.count - a.count);
}

function AskAdmission({ collegeId }: { collegeId: string }) {
  const [q, setQ] = useState("What is the admission process and which documents do I need?");
  const m = useMutation({
    mutationFn: () => post<{ answer: { answer: string; steps: { title: string; detail: string; confirmWithCollege: boolean }[]; documents: string[]; unknowns: string[] }; website: string | null }>("/admission/ask", { collegeId, question: q }),
  });
  return (
    <Panel>
      <PanelTitle sub="Answers use only this college's sourced record.">
        <span className="inline-flex items-center gap-2"><MessageSquare className="h-4 w-4 text-brand" /> Admission assistant</span>
      </PanelTitle>
      <Textarea rows={3} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Your admission question" />
      <Button className="mt-3 w-full" onClick={() => m.mutate()} loading={m.isPending} disabled={q.length < 3}>Ask</Button>
      <ErrorNote error={m.error} className="mt-3" />
      {m.data && (
        <div className="mt-4 space-y-3 text-sm">
          <p>{m.data.answer.answer}</p>
          {m.data.answer.steps.length > 0 && (
            <ol className="space-y-2">
              {m.data.answer.steps.map((s, i) => (
                <li key={i} className="text-xs">
                  <span className="font-semibold text-ink">{i + 1}. {s.title}</span>
                  {s.confirmWithCollege && <span className="chip-gold ml-1.5">Confirm with college</span>}
                  <p className="text-slate">{s.detail}</p>
                </li>
              ))}
            </ol>
          )}
          {m.data.answer.documents.length > 0 && <p className="text-xs"><span className="font-semibold">Documents to confirm:</span> {m.data.answer.documents.join(", ")}</p>}
          {m.data.answer.unknowns.length > 0 && <p className="text-xs text-warn">Not in our data: {m.data.answer.unknowns.join("; ")}</p>}
        </div>
      )}
    </Panel>
  );
}
