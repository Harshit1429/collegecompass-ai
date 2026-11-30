import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { StageRail, STAGES, type StageId } from "@/components/StageRail";
import { FactValue, SourceLegend } from "@/components/Provenance";
import { get } from "@/lib/api";
import { inr } from "@/lib/format";
import type { College, CollegeSummary, ResolvedFact } from "@/lib/types";
import { Skeleton } from "@/components/ui";

const STAGE_DETAIL: Record<StageId, { heading: string; body: string; points: string[]; to: string; cta: string }> = {
  discover: {
    heading: "Choose a college with the numbers in front of you",
    body: "Search by course, city, budget and Class 12 marks. Every fee and package links to the page it came from, and conflicting figures are flagged instead of hidden.",
    points: ["A course finder for BCA vs BTech vs BSc vs BBA", "Side-by-side comparison of up to four colleges", "Match scores with the formula shown"],
    to: "/colleges",
    cta: "Browse colleges",
  },
  enroll: {
    heading: "Track every admission step, college by college",
    body: "Start from a checklist, edit it to match what your college publishes, and add due dates. Ask the admission assistant about a specific college; it says when it doesn't know.",
    points: ["Editable admission checklist", "Document list to confirm with the college", "Fee milestones on your dashboard"],
    to: "/register",
    cta: "Start tracking",
  },
  develop: {
    heading: "A semester-by-semester plan that knows your year",
    body: "Tell us your degree, year, skills and weekly hours. You get the next skills to learn, free courses first, and a plan that fits the time you actually have.",
    points: ["Prerequisite-aware skill path", "Free and paid courses for each skill", "Timeline based on your weekly hours"],
    to: "/register",
    cta: "Build my plan",
  },
  prepare: {
    heading: "Projects, interviews and applications in one place",
    body: "Pick projects at your level, practise interview questions with feedback, and track every application from saved to offer.",
    points: ["Project plans with milestones", "Mock interview questions with feedback", "Internships matched against your skills"],
    to: "/register",
    cta: "Start preparing",
  },
  graduate: {
    heading: "First job or postgraduate study",
    body: "Compare career paths by the skills you already have, see which certifications matter, and weigh MCA, MSc or MBA against going straight to work.",
    points: ["Career paths with skill coverage", "Higher-education routes and entrance exams", "Fresher openings from public listings"],
    to: "/register",
    cta: "Explore paths",
  },
  evolve: {
    heading: "Keep learning after the degree",
    body: "Your profile grows with you. Regenerate your roadmap when your goals change and keep track of new skills and certifications.",
    points: ["Roadmaps you can regenerate", "Skill tracking over time", "Career switching guidance"],
    to: "/register",
    cta: "Create an account",
  },
};

export default function Landing() {
  const [stage, setStage] = useState<StageId>("discover");
  const detail = STAGE_DETAIL[stage];
  const colleges = useQuery({ queryKey: ["colleges", "landing"], queryFn: () => get<{ results: CollegeSummary[] }>("/colleges", { sort: "fee-asc", course: "any" }) });
  const sample = useQuery({ queryKey: ["college", "manipal-university-jaipur"], queryFn: () => get<{ college: College; resolved: Record<string, ResolvedFact<number>> }>("/colleges/manipal-university-jaipur") });

  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full bg-lavender/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -left-32 top-40 h-[360px] w-[360px] rounded-full bg-brand-100 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-14 sm:pt-20">
          <div className="max-w-3xl">
            <span className="chip-brand">For students across India, from Class 12 to first job</span>
            <h1 className="mt-5 text-[2.5rem] font-extrabold leading-[1.08] tracking-tight sm:text-[3.5rem]">From choosing a college to your first offer letter.</h1>
            <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-slate">
              CollegeCompass AI stays with you for the whole journey. It helps you pick a course and college before admission, plans what to learn each semester, and prepares you for placements after.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/course-finder" className="btn-primary h-11 px-5">Help me choose a course</Link>
              <Link to="/colleges" className="btn-outline h-11 px-5">Find a college</Link>
              <Link to="/register" className="btn-ghost h-11 px-5">I'm already in college</Link>
            </div>
          </div>

          <div className="panel mt-14 px-4 pb-6 pt-7 sm:px-8">
            <StageRail onSelect={setStage} selected={stage} />
            <div className="mt-8 grid gap-8 border-t border-stone pt-8 md:grid-cols-[1.1fr_1fr]">
              <div>
                <p className="text-sm font-semibold text-brand">Stage {STAGES.findIndex((s) => s.id === stage) + 1} of 6</p>
                <h2 className="mt-2 text-[1.7rem] leading-snug">{detail.heading}</h2>
                <p className="mt-3 max-w-prose text-slate">{detail.body}</p>
                <Link to={detail.to} className="btn-accent mt-6">{detail.cta}</Link>
              </div>
              {stage === "discover" ? (
                <div className="rounded-2xl bg-gradient-to-br from-brand-50 to-white p-5 ring-1 ring-brand-100">
                  <p className="text-sm font-bold text-ink">Lowest listed fees right now</p>
                  <p className="mt-0.5 text-xs text-slate">Live from the CollegeCompass database</p>
                  <ul className="mt-4 divide-y divide-brand-100">
                    {colleges.isLoading && [0, 1, 2].map((i) => <li key={i} className="py-3"><div className="h-4 w-2/3 animate-pulse rounded bg-brand-100" /></li>)}
                    {colleges.data?.results.slice(0, 4).map((c) => (
                      <li key={c.id} className="flex items-baseline justify-between gap-4 py-3">
                        <Link to={`/colleges/${c.slug}`} className="text-sm font-semibold text-ink hover:text-brand">
                          {c.name}
                          <span className="block text-2xs font-normal text-slate">{c.city}, {c.state}</span>
                        </Link>
                        <span className="num shrink-0 text-sm font-bold text-brand-700">{inr(c.programmeFee)}</span>
                      </li>
                    ))}
                    {colleges.isError && <li className="py-3 text-sm text-slate">Start the API server to see live data.</li>}
                  </ul>
                </div>
              ) : (
                <ul className="space-y-3 self-center">
                  {detail.points.map((p) => (
                    <li key={p} className="flex items-center gap-3 rounded-xl bg-brand-50 px-4 py-3 text-sm font-medium text-ink">
                      <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />
                      {p}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </section>

      <LiveData />

      <section className="border-y border-stone bg-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-[2rem] font-bold leading-tight">Every figure tells you where it came from.</h2>
            <p className="mt-3 max-w-prose text-slate">
              College data on most sites has no date and no source. Ours does. Click the marker next to any number to see the page it came from, when it was collected, and whether other sources disagree.
            </p>
            <div className="mt-6">
              <SourceLegend />
            </div>
          </div>
          <div className="rounded-md border border-stone bg-canvas p-6">
            {sample.isLoading && <Skeleton className="h-40 w-full" />}
            {sample.data && (
              <>
                <p className="text-xl font-bold text-ink">{sample.data.college.name}</p>
                <p className="text-sm text-slate">BCA, 3 years</p>
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                  <div>
                    <dt className="text-slate">Programme fee</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-ink">
                      <FactValue fact={sample.data.resolved.programmeFee} format={(v) => inr(v)} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate">Hostel per year</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-ink">
                      <FactValue fact={sample.data.resolved.hostelAnnual} format={(v) => inr(v)} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate">Median package</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-ink">
                      <FactValue fact={sample.data.resolved.medianLPA} format={(v) => `₹${v} LPA`} empty="Not published in our sources" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate">Seats</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-ink">
                      <FactValue fact={sample.data.resolved.seats} format={(v) => String(v)} />
                    </dd>
                  </div>
                </dl>
                <Link to={`/colleges/${sample.data.college.slug}`} className="link mt-6 inline-flex items-center gap-1 text-sm">
                  Open the full profile <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
            {sample.isError && <p className="text-sm text-slate">Start the API server to see a live example.</p>}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <h2 className="max-w-2xl text-[2rem] font-bold leading-tight">How college data gets here</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-4">
          {[
            ["Collect", "Scrapingdog fetches public pages from official college websites. Every request is logged and capped."],
            ["Extract", "The page is read for fees, eligibility and placement figures, each kept with the exact line it came from."],
            ["Review", "An admin checks each extracted value against its quote before it reaches students."],
            ["Show", "Students see the value with its source, collection date and any disagreement between sources."],
          ].map(([t, b], i) => (
            <li key={t} className="rounded-2xl bg-white p-5 shadow-card">
              <p className="num text-sm font-bold text-brand">{i + 1}</p>
              <p className="mt-1 font-semibold text-ink">{t}</p>
              <p className="mt-1.5 text-sm text-slate">{b}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto mb-16 max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-brand-700 px-2 text-white shadow-brand">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-14 md:flex-row md:items-center">
          <div>
            <h2 className="text-[1.8rem] font-bold text-white">Start with a two-minute profile.</h2>
            <p className="mt-1 text-white/75">Everything else in CollegeCompass adapts to it.</p>
          </div>
          <Link to="/register" className="btn bg-white text-brand-700 hover:bg-brand-50">
            Create your profile
          </Link>
        </div>
      </section>
    </>
  );
}

function LiveData() {
  const f = useQuery({ queryKey: ["facets"], queryFn: () => get<{ total: number; courses: { name: string; count: number }[]; states: { state: string; count: number; cities: { city: string; count: number }[] }[] }>("/colleges/facets") });
  const programmes = (f.data?.courses ?? []).filter((c) => c.count > 0);
  const stats = [
    { label: "Colleges with sourced data", value: f.data?.total ?? 0 },
    { label: "States and territories", value: f.data?.states.length ?? 0 },
    { label: "Programmes covered", value: programmes.length },
    { label: "Cities", value: f.data?.states.reduce((n, s) => n + s.cities.length, 0) ?? 0 },
  ];
  return (
    <section className="mx-auto max-w-6xl px-5 py-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-[2rem] leading-tight">Real colleges, growing every day</h2>
          <p className="mt-3 text-slate">CollegeCompass finds official college websites across India and reads their fee, admission and placement pages. These numbers come straight from the live database.</p>
        </div>
        <Link to="/colleges" className="btn-outline">Browse all colleges</Link>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="panel p-5">
            {f.isLoading ? <Skeleton className="h-8 w-20" /> : <p className="num text-3xl font-extrabold text-brand">{s.value.toLocaleString("en-IN")}</p>}
            <p className="mt-1 text-sm font-semibold text-ink">{s.label}</p>
          </div>
        ))}
      </div>
      {f.data && f.data.states.length > 0 && (
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <div className="panel p-6">
            <h3 className="text-base">Explore by state</h3>
            <div className="mt-4 flex flex-wrap gap-2">
              {f.data.states.map((s) => (
                <Link key={s.state} to={`/colleges?state=${encodeURIComponent(s.state)}&course=any`} className="rounded-full border border-stone bg-white px-3.5 py-1.5 text-[13px] font-semibold text-ink transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">
                  {s.state} <span className="num font-normal text-slate">{s.count}</span>
                </Link>
              ))}
            </div>
          </div>
          <div className="panel p-6">
            <h3 className="text-base">Explore by programme</h3>
            <ul className="mt-3 divide-y divide-stone">
              {programmes.map((c) => (
                <li key={c.name}>
                  <Link to={`/colleges?course=${encodeURIComponent(c.name)}`} className="flex items-center justify-between py-2.5 text-sm font-semibold text-ink hover:text-brand">
                    {c.name}<span className="num text-xs font-normal text-slate">{c.count.toLocaleString("en-IN")} colleges</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link to="/course-finder" className="btn-accent btn-sm mt-4">Not sure which programme? Take the course finder</Link>
          </div>
        </div>
      )}
    </section>
  );
}
