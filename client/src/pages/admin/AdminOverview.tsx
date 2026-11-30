import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import { relative } from "@/lib/format";
import { ErrorNote, LoadingRows, PageHeader, Panel, PanelTitle } from "@/components/ui";
import { ServiceStatus } from "@/components/brand";
import { AdminOnly, Gauge } from "./shared";

interface Overview {
  counts: Record<string, number>;
  credits: { used: number; cap: number; calls: number; configured: boolean; lastCallAt: string | null };
  recentJobs: { id: string; endpoint: string; target: string; credits: number; status: number | string; ok: boolean; durationMs: number; createdAt: string; note?: string }[];
  ai: { requestsToday: number; tokensToday: number; tokensAllTime: number };
}

export default function AdminOverview() {
  return <AdminOnly><Inner /></AdminOnly>;
}

function Inner() {
  const q = useQuery({ queryKey: ["admin-overview"], queryFn: () => get<Overview>("/admin/overview") });
  if (q.isLoading) return <LoadingRows rows={4} />;
  if (q.error || !q.data) return <ErrorNote error={q.error} />;
  const d = q.data;
  const stats: [string, number, string?][] = [
    ["Colleges", d.counts.colleges, "/app/admin/colleges"],
    ["Unverified facts", d.counts.unverifiedFacts, "/app/admin/verification"],
    ["Pending extraction reviews", d.counts.pendingReviews, "/app/admin/scraping"],
    ["Courses", d.counts.courses],
    ["Opportunities cached", d.counts.opportunities],
    ["Users", d.counts.users, "/app/admin/users"],
  ];
  return (
    <div>
      <PageHeader title="Admin overview" lead="Data health, Scrapingdog credit use and AI usage for this deployment." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel>
          <PanelTitle sub={d.credits.configured ? `${d.credits.calls} calls. Last ${relative(d.credits.lastCallAt)}.` : "SCRAPINGDOG_API_KEY is not set."}>Scrapingdog credits</PanelTitle>
          <Gauge used={d.credits.used} cap={d.credits.cap} />
          <p className="mt-3 text-xs text-slate">The cap is enforced in code before each request. Static pages cost 1 credit, JS-rendered 5, Google Jobs 5.</p>
        </Panel>
        <Panel>
          <PanelTitle>OpenAI usage</PanelTitle>
          <dl className="grid grid-cols-2 gap-4">
            <div><dt className="text-xs text-slate">Requests today</dt><dd className="num text-2xl font-semibold text-navy">{d.ai.requestsToday}</dd></div>
            <div><dt className="text-xs text-slate">Tokens today</dt><dd className="num text-2xl font-semibold text-navy">{d.ai.tokensToday.toLocaleString("en-IN")}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-slate">{d.ai.tokensAllTime.toLocaleString("en-IN")} tokens all time. Per-user daily limits apply.</p>
        </Panel>
        <Panel>
          <PanelTitle>Services</PanelTitle>
          <ServiceStatus />
        </Panel>
      </div>
      <div className="mt-6 grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, n, to]) => {
          const inner = <><p className="num text-2xl font-semibold text-navy">{n}</p><p className="text-xs text-slate">{label}</p></>;
          return to ? <Link key={label} to={to} className="panel p-4 hover:border-navy">{inner}</Link> : <div key={label} className="panel p-4">{inner}</div>;
        })}
      </div>
      <Panel className="mt-6" pad={false}>
        <div className="px-6 pt-5"><PanelTitle>Recent scraping requests</PanelTitle></div>
        {d.recentJobs.length === 0 ? <p className="px-6 pb-6 text-sm text-slate">No requests yet.</p> : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead><tr><th>When</th><th>Endpoint</th><th>Target</th><th className="text-right">Credits</th><th>Status</th></tr></thead>
              <tbody>
                {d.recentJobs.map((j) => (
                  <tr key={j.id}>
                    <td className="whitespace-nowrap text-slate">{relative(j.createdAt)}</td>
                    <td><code className="text-xs">{j.endpoint}</code></td>
                    <td className="max-w-xs truncate text-xs" title={j.target}>{j.target}</td>
                    <td className="num text-right">{j.ok ? j.credits : 0}</td>
                    <td>{j.ok ? <span className="chip-forest">OK</span> : <span className="chip-rust">{String(j.status)}</span>}{j.note && <p className="text-2xs text-rust">{j.note}</p>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
