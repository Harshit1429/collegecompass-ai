import { Link } from "react-router-dom";

export default function About() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <h1 className="text-[2.6rem] font-normal leading-tight">Most platforms stop helping once you get admission. We don't.</h1>
      <div className="mt-8 space-y-5 font-serif text-[1.15rem] leading-[1.75] text-ink">
        <p>
          A student in India makes their biggest education decisions with scattered, undated and often contradictory information: fee figures copied between websites, placement numbers without a year, and advice that ignores the student's own marks, budget and goals.
        </p>
        <p>
          CollegeCompass AI is built around one persistent student profile. Before admission it helps you compare colleges with sourced data. During your degree it turns your year, skills and available hours into a realistic learning plan. Before graduation it helps with projects, interviews and applications. After graduation it keeps going.
        </p>
        <p>We hold ourselves to three rules.</p>
      </div>
      <dl className="mt-6 divide-y divide-stone border-y border-stone">
        {[
          ["No invented facts", "Fees, packages, deadlines and prices come from a source we can show you, or they are marked as not available."],
          ["No hidden formulas", "Match scores and progress figures show how they were calculated and what they leave out."],
          ["No guarantees", "We never promise admission, a placement or a salary. We help you make an informed decision."],
        ].map(([t, b]) => (
          <div key={t} className="grid gap-1 py-5 sm:grid-cols-[200px_1fr]">
            <dt className="font-semibold text-navy">{t}</dt>
            <dd className="text-slate">{b}</dd>
          </div>
        ))}
      </dl>
      <Link to="/register" className="btn-primary mt-10">
        Create your profile
      </Link>
    </div>
  );
}
