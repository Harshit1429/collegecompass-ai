import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { get } from "@/lib/api";
import { dateShort } from "@/lib/format";
import { ComingSoon, EmptyState, PageHeader, Panel, PanelTitle } from "@/components/ui";

export default function Simple({ page }: { page: "scholarships" | "notifications" }) {
  if (page === "scholarships") {
    return (
      <div>
        <PageHeader title="Scholarships" lead="Scholarship matching needs verified eligibility rules and deadlines, which change every year." />
        <ComingSoon title="Scholarship finder is coming soon" body="We're adding scholarships only with official sources, amounts, deadlines and eligibility. Until then, check the National Scholarship Portal and your state's scholarship portal, and use the financial planner to see how a scholarship changes your total cost." />
        <div className="mt-6 flex gap-3">
          <a className="btn-outline" href="https://scholarships.gov.in" target="_blank" rel="noreferrer">National Scholarship Portal</a>
          <Link to="/app/finance" className="btn-primary">Open the financial planner</Link>
        </div>
      </div>
    );
  }
  return <Reminders />;
}

function Reminders() {
  const q = useQuery({ queryKey: ["dashboard"], queryFn: () => get<{ deadlines?: { label: string; date: string; kind: string; route: string }[] }>("/me/dashboard") });
  const items = q.data?.deadlines ?? [];
  return (
    <div>
      <PageHeader title="Reminders" lead="Dates you've added to admission steps, applications and project milestones." />
      <Panel>
        <PanelTitle>Upcoming</PanelTitle>
        {items.length === 0 ? (
          <EmptyState title="Nothing scheduled" body="Add due dates in the admission tracker, application tracker or project milestones." />
        ) : (
          <ul className="divide-y divide-stone">
            {items.map((d, i) => (
              <li key={i} className="flex items-center gap-3 py-3 text-sm">
                <CalendarClock className="h-4 w-4 text-gold" />
                <Link to={d.route} className="flex-1 hover:text-teal">{d.label}</Link>
                <span className="chip-neutral capitalize">{d.kind}</span>
                <span className="num text-slate">{dateShort(d.date)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <div className="mt-6">
        <ComingSoon title="Email and push reminders are coming soon" body="Today, reminders appear here and on your dashboard. Notification preferences and email delivery will arrive with the next release." />
      </div>
    </div>
  );
}
