import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { get, post } from "@/lib/api";
import { dateShort } from "@/lib/format";
import { Button, EmptyState, ErrorNote, LoadingRows, PageHeader, Panel, Tabs } from "@/components/ui";
import { AdminOnly } from "./shared";

interface Row { collegeId: string; collegeName: string; path: string; index: number; value: unknown; sourceUrl: string; sourceName: string; sourceCategory: string; reportingPeriod?: string; extractedAt: string; method: string; status: string; note?: string }

const LABEL: Record<string, string> = {
  establishedYear: "Established", accreditation: "Accreditation", hostelAnnual: "Hostel per year", recruiters: "Recruiters",
  "placements.medianLPA": "Median package (LPA)", "placements.averageLPA": "Average package (LPA)", "placements.highestLPA": "Highest package (LPA)", "placements.placementPercent": "Placement %",
};
const label = (p: string) => LABEL[p] ?? p.replace(/^courses\.\d+\./, "BCA ").replace(/([A-Z])/g, " $1").toLowerCase();

export default function AdminVerification() {
  return <AdminOnly><Inner /></AdminOnly>;
}

function Inner() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<"unverified" | "verified" | "rejected" | "all">("unverified");
  const q = useQuery({ queryKey: ["facts", status], queryFn: () => get<{ results: Row[] }>("/admin/facts", { status }) });
  const decide = useMutation({ mutationFn: (v: { collegeId: string; path: string; index: number; status: string }) => post("/admin/facts/decide", v), onSuccess: () => qc.invalidateQueries() });

  return (
    <div>
      <PageHeader title="Source verification" lead="Open each source, check the value, then verify or reject it. Rejected values are hidden from students; verified values are preferred when sources disagree." actions={<Tabs value={status} onChange={setStatus} options={[{ value: "unverified", label: "Unverified" }, { value: "verified", label: "Verified" }, { value: "rejected", label: "Rejected" }, { value: "all", label: "All" }]} />} />
      {q.isLoading && <LoadingRows rows={6} />}
      <ErrorNote error={q.error ?? decide.error} />
      {q.data?.results.length === 0 && <EmptyState title="Nothing here" body="No facts with this status." />}
      {q.data && q.data.results.length > 0 && (
        <Panel pad={false} className="overflow-x-auto">
          <table className="table-base min-w-[760px]">
            <thead><tr><th>College</th><th>Field</th><th>Value</th><th>Source</th><th className="w-48">Decision</th></tr></thead>
            <tbody>
              {q.data.results.map((r) => (
                <tr key={`${r.collegeId}-${r.path}-${r.index}`}>
                  <td className="font-semibold text-navy">{r.collegeName}</td>
                  <td className="text-slate">{label(r.path)}</td>
                  <td className="num">{Array.isArray(r.value) ? r.value.join(", ") : String(r.value)}{r.note && <p className="max-w-xs text-2xs text-slate">{r.note}</p>}</td>
                  <td className="text-xs">
                    <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1">{r.sourceName} <ExternalLink className="h-3 w-3" /></a>
                    <p className="text-slate">{r.sourceCategory}, {r.reportingPeriod ?? "period not stated"}, collected {dateShort(r.extractedAt)}</p>
                  </td>
                  <td>
                    <div className="flex gap-1.5">
                      {r.status !== "verified" && <Button size="sm" variant="accent" onClick={() => decide.mutate({ collegeId: r.collegeId, path: r.path, index: r.index, status: "verified" })}>Verify</Button>}
                      {r.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => decide.mutate({ collegeId: r.collegeId, path: r.path, index: r.index, status: "rejected" })}>Reject</Button>}
                      {r.status !== "unverified" && <Button size="sm" variant="ghost" onClick={() => decide.mutate({ collegeId: r.collegeId, path: r.path, index: r.index, status: "unverified" })}>Reset</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
