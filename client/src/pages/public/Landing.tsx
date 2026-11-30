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
  const colleges = useQuery({ queryKey: ["colleges", "landing"], queryFn: () => get<{ results: CollegeSummary[] }>("/colleges", { sort: "fee-asc" }) });
  const sample = useQuery({ queryKey: ["college", "manipal-university-jaipur"], queryFn: () => get<{ college: College; resolved: Record<string, ResolvedFact<number>> }>("/colleges/manipal-university-jaipur") });

  return (
    <>
      <section className="bg-navy text-ivory">
        <div className="mx-auto max-w-6xl px-5 pb-14 pt-16 sm:pt-20">
          <div className="max-w-3xl">
            <h1 className="font-serif text-[2.6rem] font-normal leading-[1.08] text-ivory sm:text-[3.6rem]">From choosing a college to your first offer letter.</h1>
            <p className="mt-5 max-w-2xl text-[17px] leading-relaxed text-ivory/75">
              CollegeCompass AI stays with you for the whole journey. It helps you pick a college before admission, plans what to learn each semester, and prepares you for placements after.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/colleges" className="btn bg-gold text-navy hover:bg-gold-100">
                Find a college
              </Link>
              <Link to="/course-finder" className="btn border border-ivory/25 text-ivory hover:bg-ivory/10">
                Help me choose a course
              </Link>
              <Link to="/register" className="btn text-ivory/80 hover:bg-ivory/10 hover:text-ivory">
                I'm already in college
              </Link>
            </div>
          </div>

          <div className="mt-16">
            <StageRail dark onSelect={setStage} selected={stage} />
          </div>
          <div className="mt-10 grid gap-10 border-t border-ivory/10 pt-10 md:grid-cols-[1.1fr_1fr]">
            <div>
              <p className="text-sm text-gold">
                Stage {STAGES.findIndex((s) => s.id === stage) + 1} of 6
              </p>
              <h2 className="mt-2 font-serif text-[1.9rem] font-normal leading-snug text-ivory">{detail.heading}</h2>
              <p className="mt-3 max-w-prose text-ivory/70">{detail.body}</p>
              <Link to={detail.to} className="btn mt-6 border border-ivory/25 text-ivory hover:bg-ivory/10">
                {detail.cta}
              </Link>
            </div>
            {stage === "discover" ? (
              <div className="rounded-md border border-ivory/10 bg-navy-900/60 p-5">
                <p className="text-sm font-semibold text-ivory">BCA in Jaipur, lowest listed fees first</p>
                <p className="mt-0.5 text-xs text-ivory/50">Live from the CollegeCompass database</p>
                <ul className="mt-4 divide-y divide-ivory/10">
                  {colleges.isLoading && [0, 1, 2].map((i) => <li key={i} className="py-3"><div className="h-4 w-2/3 animate-pulse rounded bg-ivory/10" /></li>)}
                  {colleges.data?.results.slice(0, 4).map((c) => (
                    <li key={c.id} className="flex items-baseline justify-between gap-4 py-3">
                      <Link to={`/colleges/${c.slug}`} className="text-sm text-ivory hover:text-gold">
                        {c.name}
                      </Link>
                      <span className="num shrink-0 text-sm text-ivory/80">{inr(c.programmeFee)}</span>
                    </li>
                  ))}
                  {colleges.isError && <li className="py-3 text-sm text-ivory/60">Start the API server to see live data.</li>}
                </ul>
              </div>
            ) : (
              <ul className="space-y-3 self-center">
                {detail.points.map((p) => (
                  <li key={p} className="flex gap-3 text-ivory/85">
                    <span className="mt-2.5 h-px w-5 shrink-0 bg-gold" />
                    {p}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-20">
        <div className="max-w-2xl">
          <h2 className="text-[2rem] font-normal leading-tight">Two students. Two different screens.</h2>
          <p className="mt-3 text-slate">The same platform gives a Class 12 applicant and a second-year student completely different guidance, because it starts from their profile.</p>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <DemoCard
            who="Priya, finishing Class 12"
            facts={["Wants BCA in Jaipur", "₹3 lakh total budget", "78% in Class 12", "Placements matter most"]}
            sees={["Colleges ranked by fit with the scoring formula shown", "Which colleges publish a minimum percentage she meets", "Fee comparison with every source linked", "An admission checklist per college"]}
          />
          <DemoCard
            who="Aarav, second-year BCA"
            facts={["Knows HTML, CSS, JavaScript, basic C++", "Wants to be a full-stack developer", "₹500 a month for learning", "2 hours a day"]}
            sees={["React, Node.js and TypeScript as next skills", "Free courses first, paid options within budget", "A semester plan sized to 14 hours a week", "Projects and internships matched to his skills"]}
          />
        </div>
      </section>

      <section className="border-y border-stone bg-white">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-[2rem] font-normal leading-tight">Every figure tells you where it came from.</h2>
            <p className="mt-3 max-w-prose text-slate">
              College data on most sites has no date and no source. Ours does. Click the marker next to any number to see the page it came from, when it was collected, and whether other sources disagree.
            </p>
            <div className="mt-6">
              <SourceLegend />
            </div>
          </div>
          <div className="rounded-md border border-stone bg-ivory p-6">
            {sample.isLoading && <Skeleton className="h-40 w-full" />}
            {sample.data && (
              <>
                <p className="font-serif text-xl text-navy">{sample.data.college.name}</p>
                <p className="text-sm text-slate">BCA, 3 years</p>
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                  <div>
                    <dt className="text-slate">Programme fee</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-navy">
                      <FactValue fact={sample.data.resolved.programmeFee} format={(v) => inr(v)} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate">Hostel per year</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-navy">
                      <FactValue fact={sample.data.resolved.hostelAnnual} format={(v) => inr(v)} />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate">Median package</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-navy">
                      <FactValue fact={sample.data.resolved.medianLPA} format={(v) => `₹${v} LPA`} empty="Not published in our sources" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate">Seats</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-navy">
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
        <h2 className="max-w-2xl text-[2rem] font-normal leading-tight">How college data gets here</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-4">
          {[
            ["Collect", "Scrapingdog fetches public pages from official college websites. Every request is logged and capped."],
            ["Extract", "OpenAI reads the page and pulls out fees, eligibility and placement figures, each with a quote from the page."],
            ["Review", "An admin checks each extracted value against its quote before it reaches students."],
            ["Show", "Students see the value with its source, collection date and any disagreement between sources."],
          ].map(([t, b], i) => (
            <li key={t} className="border-t border-navy pt-4">
              <p className="num text-sm text-bronze">{i + 1}</p>
              <p className="mt-1 font-semibold text-navy">{t}</p>
              <p className="mt-1.5 text-sm text-slate">{b}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-forest text-ivory">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-14 md:flex-row md:items-center">
          <div>
            <h2 className="font-serif text-[1.8rem] font-normal text-ivory">Start with a two-minute profile.</h2>
            <p className="mt-1 text-ivory/70">Everything else in CollegeCompass adapts to it.</p>
          </div>
          <Link to="/register" className="btn bg-ivory text-forest hover:bg-parchment">
            Create your profile
          </Link>
        </div>
      </section>
    </>
  );
}

function DemoCard({ who, facts, sees }: { who: string; facts: string[]; sees: string[] }) {
  return (
    <article className="panel overflow-hidden">
      <div className="border-b border-stone bg-parchment/50 px-6 py-5">
        <h3 className="font-serif text-xl">{who}</h3>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {facts.map((f) => (
            <li key={f} className="chip-neutral bg-white">
              {f}
            </li>
          ))}
        </ul>
      </div>
      <div className="px-6 py-5">
        <p className="text-sm font-semibold text-navy">What CollegeCompass shows</p>
        <ul className="mt-3 space-y-2 text-sm text-ink">
          {sees.map((s) => (
            <li key={s} className="flex gap-3">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-gold" />
              {s}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}
