import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { get } from "@/lib/api";
import { inr } from "@/lib/format";
import type { CollegeSummary } from "@/lib/types";
import { Panel, PanelTitle } from "@/components/ui";

type Row = CollegeSummary & { distanceKm: number | null; sameCity: boolean };

export function NearbyColleges({ collegeId, course, base }: { collegeId: string; course?: string | null; base: string }) {
  const q = useQuery({ queryKey: ["nearby", collegeId, course], queryFn: () => get<{ city: string; results: Row[] }>(`/colleges/${collegeId}/nearby`, course ? { course } : undefined) });
  if (!q.data?.results.length) return null;
  return (
    <Panel>
      <PanelTitle sub={`Other colleges in and around ${q.data.city}. Distances are straight-line and approximate.`}>Nearby colleges</PanelTitle>
      <ul className="divide-y divide-stone">
        {q.data.results.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <Link to={`${base}/colleges/${r.slug}${course ? `?course=${encodeURIComponent(course)}` : ""}`} className="block truncate font-semibold text-ink hover:text-brand">{r.name}</Link>
              <p className="flex items-center gap-1 text-xs text-slate">
                <MapPin className="h-3 w-3" />
                {r.city}{r.sameCity ? " · same city" : r.distanceKm !== null ? ` · about ${r.distanceKm} km` : ""}
                {r.accreditation ? ` · ${r.accreditation}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-right text-sm">
              <p className="num font-semibold text-ink">{r.programmeFee !== null ? inr(r.programmeFee, { compact: true }) : "—"}</p>
              <p className="text-2xs text-slate">{r.course?.name ?? "Programme"} fee</p>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
