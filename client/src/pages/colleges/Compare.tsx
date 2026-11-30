import { useMemo, useRef, useState } from "react";
import { CollegePicker } from "@/components/CollegePicker";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { X } from "lucide-react";
import { post } from "@/lib/api";
import { useCompare } from "@/lib/compare";
import { cx, inr, lpa } from "@/lib/format";
import type { CollegeSummary } from "@/lib/types";
import { AXIS, GRID, keepOrder, SERIES, SINGLE, TOOLTIP } from "@/lib/chart";
import { EmptyState, ErrorNote, LoadingRows, PageHeader, Panel, PanelTitle, Select, Tabs, Toggle } from "@/components/ui";

type Row = CollegeSummary & { hostelTotal: number | null; totalCost: number | null; costToPackageRatio: number | null; costToPackageBasis: string | null; accreditationScore: number | null };

export default function Compare({ inApp = false }: { inApp?: boolean }) {
  const base = inApp ? "/app" : "";
  const compare = useCompare();
  const [includeHostel, setIncludeHostel] = useState(false);
  const [view, setView] = useState<"charts" | "table">("charts");
  const [sp, setSp] = useSearchParams();
  const course = sp.get("course") ?? "BCA";
  const names = useRef<Record<string, string>>({});
  const ids = compare.ids;
  const q = useQuery({
    queryKey: ["compare", ids, includeHostel, course],
    queryFn: () => post<{ results: Row[]; notes: string[]; enriching?: boolean }>("/colleges/compare", { ids, includeHostel, course }),
    enabled: ids.length >= 2,
    placeholderData: (p) => p,
    refetchInterval: (query) => (query.state.data?.enriching && query.state.dataUpdateCount < 20 ? 3000 : false),
  });
  const rows = q.data?.results ?? [];
  const short = (r: Row) => r.shortName ?? r.name.split(" ").slice(0, 2).join(" ");

  const costData = rows.map((r) => ({ name: short(r), Programme: r.programmeFee ?? 0, Hostel: r.hostelTotal ?? 0, missing: r.programmeFee === null }));
  const pkgData = rows.map((r) => ({ name: short(r), Median: r.medianLPA, Average: r.averageLPA, Highest: r.highestLPA }));
  const radarData = useMemo(() => {
    if (!rows.length) return [];
    const maxCost = Math.max(...rows.map((r) => r.totalCost ?? 0));
    const maxPkg = Math.max(...rows.map((r) => r.medianLPA ?? r.averageLPA ?? 0));
    const completeness = (r: Row) => [r.programmeFee, r.hostelAnnual, r.medianLPA ?? r.averageLPA, r.accreditation, r.minClass12Percent].filter((x) => x !== null).length * 20;
    const axes = [
      { axis: "Affordability", f: (r: Row) => (r.totalCost && maxCost ? Math.round((1 - r.totalCost / maxCost) * 70 + 30) : 0) },
      { axis: "Reported package", f: (r: Row) => { const p = r.medianLPA ?? r.averageLPA; return p && maxPkg ? Math.round((p / maxPkg) * 100) : 0; } },
      { axis: "Accreditation", f: (r: Row) => r.accreditationScore ?? 0 },
      { axis: "Data completeness", f: completeness },
    ];
    return axes.map((a) => Object.fromEntries([["axis", a.axis], ...rows.map((r) => [short(r), a.f(r)])]));
  }, [rows]);
  const hasPkg = rows.some((r) => r.medianLPA !== null || r.averageLPA !== null || r.highestLPA !== null);

  const params: { label: string; render: (r: Row) => React.ReactNode }[] = [
    { label: "Programme fee", render: (r) => <>{inr(r.programmeFee)}{r.programmeFeeDerived && <span className="block text-2xs text-brand">annual × years</span>}</> },
    { label: "Hostel per year", render: (r) => inr(r.hostelAnnual) },
    { label: includeHostel ? "Total incl. hostel" : "Total cost", render: (r) => <span className="font-semibold text-ink">{inr(r.totalCost)}</span> },
    { label: "Median package", render: (r) => lpa(r.medianLPA) },
    { label: "Average package", render: (r) => lpa(r.averageLPA) },
    { label: "Highest package", render: (r) => lpa(r.highestLPA) },
    { label: "Placement scope", render: (r) => <span className="text-xs">{r.placementScope ?? "—"}</span> },
    { label: "Cost ÷ yearly package", render: (r) => (r.costToPackageRatio !== null ? <>{r.costToPackageRatio}× <span className="text-2xs text-slate">({r.costToPackageBasis})</span></> : "—") },
    { label: "Accreditation", render: (r) => r.accreditation ?? "—" },
    { label: "Minimum Class 12", render: (r) => (r.minClass12Percent !== null ? `${r.minClass12Percent}%` : "Not available") },
    { label: "Duration", render: (r) => `${r.course?.durationYears ?? "—"} years` },
    { label: "Type", render: (r) => (r.institutionType === "university" ? "University" : "Affiliated college") },
    { label: "Location", render: (r) => r.city },
    { label: "Sources disagree on", render: (r) => (r.conflicts.length ? <span className="text-danger">{r.conflicts.join(", ")}</span> : "—") },
  ];

  return (
    <div className={cx(!inApp && "mx-auto max-w-6xl px-5 py-12")}>
      <PageHeader title="Compare colleges" lead="Pick up to four. Costs and packages come from each college's sources; gaps stay visible." />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        {ids.map((id, i) => {
          const c = { name: rows.find((x) => x.id === id)?.name ?? names.current[id] };
          return (
            <span key={id} className="inline-flex h-9 items-center gap-2 rounded border border-stone bg-white pl-3 pr-1.5 text-sm">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: SERIES[i] }} />
              {c?.name ?? id}
              <button onClick={() => compare.toggle(id)} className="rounded p-1 text-slate hover:bg-parchment hover:text-ink" aria-label={`Remove ${c?.name ?? id}`}>
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          );
        })}
        {ids.length < 4 && <CollegePicker className="w-72" course={course} exclude={ids} placeholder="Add a college" onPick={(c) => { names.current[c.id] = c.name; compare.toggle(c.id); }} />}
        <div className="ml-auto flex items-center gap-4">
          <Select className="h-9 w-40" value={course} onChange={(e) => setSp({ course: e.target.value }, { replace: true })} aria-label="Programme to compare">
            {["BCA", "BTech CSE", "BSc Computer Science", "BSc Data Science", "BBA", "BCom", "BA Economics", "MCA", "MBA"].map((x) => <option key={x}>{x}</option>)}
          </Select>
          <Toggle checked={includeHostel} onChange={setIncludeHostel} label="Include hostel" />
          <Tabs value={view} onChange={setView} options={[{ value: "charts", label: "Charts" }, { value: "table", label: "Table" }]} />
        </div>
      </div>

      {ids.length < 2 && <EmptyState title="Choose at least two colleges" body={<>Use the menu above, or tick colleges on the <Link to={`${base}/colleges`} className="link">college list</Link>.</>} />}
      {q.isLoading && <LoadingRows rows={4} />}
      {q.data?.enriching && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-lavender bg-parchment px-4 py-3 text-sm text-ink" role="status">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-hidden />
          Looking up missing fees and placements on the web. The table updates by itself in a few seconds.
        </div>
      )}
      <ErrorNote error={q.error} />

      {rows.length >= 2 && (
        <>
          <Panel pad={false} className="overflow-x-auto">
            <table className="table-base min-w-[640px]">
              <thead>
                <tr>
                  <th className="w-48">Parameter</th>
                  {rows.map((r, i) => (
                    <th key={r.id}>
                      <span className="inline-flex items-center gap-2 text-ink">
                        <span className="h-2 w-2 rounded-full" style={{ background: SERIES[i] }} />
                        <Link to={`${base}/colleges/${r.slug}`} className="hover:text-brand">{r.name}</Link>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {params.map((p) => (
                  <tr key={p.label}>
                    <td className="text-slate">{p.label}</td>
                    {rows.map((r) => <td key={r.id} className="num">{p.render(r)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          {view === "charts" && (
            <div className="mt-6 grid gap-6 lg:grid-cols-2">
              <Panel>
                <PanelTitle sub={includeHostel ? "Programme fee plus hostel for the full course." : "Programme fee for the full course."}>Total cost</PanelTitle>
                <div className="h-64">
                  <ResponsiveContainer>
                    <BarChart data={costData} margin={{ left: 8, right: 8 }} barCategoryGap="30%">
                      <CartesianGrid vertical={false} stroke={GRID} />
                      <XAxis dataKey="name" tick={AXIS} axisLine={false} tickLine={false} />
                      <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => `₹${v / 100000}L`} width={48} />
                      <Tooltip {...TOOLTIP} formatter={(v) => inr(Number(v))} />
                      {includeHostel && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
                      <Bar dataKey="Programme" stackId="a" fill={SINGLE} radius={includeHostel ? [0, 0, 0, 0] : [4, 4, 0, 0]} stroke="#fff" strokeWidth={includeHostel ? 2 : 0} />
                      {includeHostel && <Bar dataKey="Hostel" stackId="a" fill={SERIES[1]} radius={[4, 4, 0, 0]} stroke="#fff" strokeWidth={2} />}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Panel>

              <Panel>
                <PanelTitle sub="Gaps mean the figure isn't published in our sources. Scope may be university-wide.">Reported placement packages (LPA)</PanelTitle>
                {hasPkg ? (
                  <div className="h-64">
                    <ResponsiveContainer>
                      <BarChart data={pkgData} margin={{ left: 0, right: 8 }} barGap={2} barCategoryGap="25%">
                        <CartesianGrid vertical={false} stroke={GRID} />
                        <XAxis dataKey="name" tick={AXIS} axisLine={false} tickLine={false} />
                        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={32} />
                        <Tooltip {...TOOLTIP} formatter={(v) => (v === null || v === undefined ? "Not available" : `₹${v} LPA`)} />
                        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} itemSorter={keepOrder(["Median", "Average", "Highest"])} />
                        <Bar dataKey="Median" fill={SERIES[0]} radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Average" fill={SERIES[1]} radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Highest" fill={SERIES[2]} radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <EmptyState title="No placement figures for these colleges" body="None of the selected colleges publish packages in our sources yet." />
                )}
              </Panel>

              <Panel className="lg:col-span-2">
                <PanelTitle sub="Each axis is scaled 0–100 within this comparison only. Missing data scores 0, so check data completeness first.">Multi-dimensional view</PanelTitle>
                <div className="grid gap-6 md:grid-cols-[1fr_280px]">
                  <div className="h-80">
                    <ResponsiveContainer>
                      <RadarChart data={radarData} outerRadius="75%">
                        <PolarGrid stroke={GRID} />
                        <PolarAngleAxis dataKey="axis" tick={{ ...AXIS, fill: "#1E1B39" }} />
                        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                        {rows.map((r, i) => (
                          <Radar key={r.id} name={short(r)} dataKey={short(r)} stroke={SERIES[i]} strokeWidth={2} fill={SERIES[i]} fillOpacity={0.08} dot={{ r: 3, fill: SERIES[i], stroke: "#fff", strokeWidth: 2 }} />
                        ))}
                        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} itemSorter={keepOrder(rows.map(short))} />
                        <Tooltip {...TOOLTIP} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  <dl className="space-y-3 text-xs text-slate">
                    <div><dt className="font-semibold text-ink">Affordability</dt><dd>Cheapest gets the most; the most expensive gets 30.</dd></div>
                    <div><dt className="font-semibold text-ink">Reported package</dt><dd>Median (or average if no median) relative to the best here.</dd></div>
                    <div><dt className="font-semibold text-ink">Accreditation</dt><dd>NAAC grade mapped A++ = 100 down to C = 35.</dd></div>
                    <div><dt className="font-semibold text-ink">Data completeness</dt><dd>20 points for each of fee, hostel, package, accreditation and minimum %.</dd></div>
                  </dl>
                </div>
              </Panel>
            </div>
          )}
          <ul className="mt-6 space-y-1 text-xs text-slate">
            {q.data?.notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </>
      )}
    </div>
  );
}
