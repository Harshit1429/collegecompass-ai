import { Link } from "react-router-dom";
import { StageRail } from "@/components/StageRail";

const steps = [
  ["Build your profile", "Tell us where you are: applicant, student or graduate. Add your course, year, marks, skills, budget and weekly study hours. You can change any of it later."],
  ["See what fits your stage", "Your dashboard changes with your stage. Applicants see colleges, comparisons and admission steps. Students see their next skills, courses, projects and internships."],
  ["Get a plan, not a list", "The journey engine orders skills by prerequisites and your year, then packs them into semesters at your weekly pace. OpenAI adds personal advice on top, using only courses from our catalogue."],
  ["Check the evidence", "Every college figure links to its source and collection date. When two sources disagree, you see both."],
  ["Track your progress", "Mark skills complete, tick off roadmap items and project milestones, and move applications through each stage."],
];

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-16">
      <h1 className="max-w-3xl text-[2.6rem] font-normal leading-tight">How CollegeCompass works</h1>
      <p className="mt-3 max-w-2xl text-slate">One profile, six stages, and guidance that changes as you move through them.</p>
      <div className="panel mt-10 px-4 py-8">
        <StageRail current="develop" />
      </div>
      <ol className="mt-12 space-y-0 divide-y divide-stone border-y border-stone">
        {steps.map(([t, b], i) => (
          <li key={t} className="grid gap-2 py-6 sm:grid-cols-[60px_220px_1fr]">
            <span className="num font-serif text-2xl text-bronze">{i + 1}</span>
            <h2 className="font-sans text-base font-bold text-navy">{t}</h2>
            <p className="text-slate">{b}</p>
          </li>
        ))}
      </ol>
      <div className="mt-12 grid gap-6 md:grid-cols-2">
        <div className="panel panel-pad">
          <h2 className="font-sans text-base font-bold">Where AI is used</h2>
          <p className="mt-2 text-sm text-slate">Explaining college trade-offs, admission questions, personalised semester advice, roadmap design, career guidance, interview questions and feedback, project plans, extracting facts from scraped pages, and the personal assistant.</p>
        </div>
        <div className="panel panel-pad">
          <h2 className="font-sans text-base font-bold">Where AI is not used</h2>
          <p className="mt-2 text-sm text-slate">Match scores, fee totals, cost ratios, timelines and progress are calculated in code so they are exact and repeatable. AI never supplies fees, dates or prices.</p>
        </div>
      </div>
      <Link to="/register" className="btn-primary mt-10">
        Create your profile
      </Link>
    </div>
  );
}
