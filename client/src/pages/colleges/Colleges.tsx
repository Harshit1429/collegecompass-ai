import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, MapPin, Search, Sparkles } from "lucide-react";
import { get, post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useCompare } from "@/lib/compare";
import { cx, inr, lpa } from "@/lib/format";
import type { CollegeSummary } from "@/lib/types";
import { Button, EmptyState, ErrorNote, Field, Input, LoadingRows, PageHeader, Panel, Select, Toggle } from "@/components/ui";
import { SourceLegend } from "@/components/Provenance";

interface Criterion { key: string; label: string; score: number | null; weight: number; explanation: string }
interface RecResult {
  results: { summary: CollegeSummary; match: { score: number | null; coverage: { used: number; total: number }; eligibility: string; criteria: Criterion[]; estimatedTotalCost: number | null } }[];
  narrative: null | { overview: string; colleges: { collegeId: string; headline: string; advantages: string[]; disadvantages: string[]; financialConsiderations: string; verifyBeforeApplying: string[] }[]; nextSteps: string[] };
  aiStatus: string;
  method: { description: string; weights: Record<string, number> };
  disclaimer: string;
}

export interface Facets { total: number; courses: { name: string; count: number }[]; states: { state: string; count: number; cities: { city: string; count: number }[] }[] }
export const useFacets = () => useQuery({ queryKey: ["facets"], queryFn: () => get<Facets>("/colleges/facets"), staleTime: 60_000 });

export default function Colleges({ inApp = false }: { inApp?: boolean }) {
  const base = inApp ? "/app" : "";
  const [sp, setSp] = useSearchParams();
  const facets = useFacets();
  const [filters, setFilters] = useState({
    q: sp.get("q") ?? "",
    course: sp.get("course") ?? "any",
    state: sp.get("state") ?? "",
    city: sp.get("city") ?? "",
    ownership: "", type: "", maxFee: "", accreditation: "", hasPlacementData: false, excludeWomenOnly: false, sort: "relevance",
  });
  const [page, setPage] = useState(1);
  const [near, setNear] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");
  const findNearMe = () => {
    if (near) { setNear(null); setPage(1); return; }
    if (!navigator.geolocation) { setLocError("Your browser can't share location."); return; }
    setLocating(true);
    setLocError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => { setNear(`${pos.coords.latitude.toFixed(3)},${pos.coords.longitude.toFixed(3)}`); setPage(1); setLocating(false); },
      () => { setLocError("Location permission was denied. Pick a state and city instead."); setLocating(false); },
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };
  const params = useMemo(
    () => ({
      q: filters.q || undefined,
      course: filters.course,
      state: filters.state || undefined,
      city: filters.city || undefined,
      ownership: filters.ownership || undefined,
      type: filters.type || undefined,
      maxFee: filters.maxFee ? Number(filters.maxFee) * 100000 : undefined,
      accreditation: filters.accreditation || undefined,
      hasPlacementData: filters.hasPlacementData ? "true" : undefined,
      womenOnly: filters.excludeWomenOnly ? "false" : undefined,
      sort: filters.sort,
      near: near ?? undefined,
      page,
      pageSize: 25,
    }),
    [filters, page, near],
  );
  const list = useQuery({ queryKey: ["colleges", params], queryFn: () => get<{ total: number; page: number; pageSize: number; enriching?: number; results: (CollegeSummary & { distanceKm?: number | null })[] }>("/colleges", params), placeholderData: (prev) => prev, refetchInterval: (query) => (query.state.data?.enriching && query.state.dataUpdateCount < 12 ? 6000 : false) });
  const set = (k: keyof typeof filters, v: string | boolean) => {
    setPage(1);
    setFilters((f) => {
      const next = { ...f, [k]: v, ...(k === "state" ? { city: "" } : {}) };
      const q = new URLSearchParams();
      for (const key of ["q", "course", "state", "city"] as const) if (next[key]) q.set(key, String(next[key]));
      setSp(q, { replace: true });
      return next;
    });
  };
  const compare = useCompare();
  const cities = facets.data?.states.find((s) => s.state === filters.state)?.cities ?? [];
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;
  const place = filters.city || filters.state || "India";

  return (
    <div className={cx(!inApp && "mx-auto max-w-6xl px-5 py-12")}>
      <PageHeader
        title={`${filters.course === "any" ? "Colleges" : `${filters.course} colleges`} in ${place}`}
        lead={`${facets.data ? `${facets.data.total.toLocaleString("en-IN")} ${facets.data.total === 1 ? "college" : "colleges"} across ${facets.data.states.length} ${facets.data.states.length === 1 ? "state" : "states and territories"}. ` : ""}Fees, eligibility and placements come with their sources. Missing data is shown as missing, never estimated.`}
        actions={
          compare.ids.length > 0 && (
            <Link to={`${base}/compare?course=${encodeURIComponent(filters.course === "any" ? "BCA" : filters.course)}`} className="btn-primary">
              Compare {compare.ids.length} selected
            </Link>
          )
        }
      />

      <div className="panel mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-300" />
          <Input className="pl-10" placeholder="Search by name or city" value={filters.q} onChange={(e) => set("q", e.target.value)} aria-label="Search colleges" />
        </div>
        <Select value={filters.course} onChange={(e) => set("course", e.target.value)} aria-label="Course">
          <option value="any">All programmes</option>
          {(facets.data?.courses ?? []).filter((c) => c.count > 0).map((c) => <option key={c.name} value={c.name}>{c.name} ({c.count})</option>)}
        </Select>
        <Select value={filters.state} onChange={(e) => set("state", e.target.value)} aria-label="State">
          <option value="">All states</option>
          {facets.data?.states.map((s) => <option key={s.state} value={s.state}>{s.state} ({s.count})</option>)}
        </Select>
        <Select value={filters.city} onChange={(e) => set("city", e.target.value)} aria-label="City" disabled={!filters.state}>
          <option value="">{filters.state ? "All cities" : "Choose a state first"}</option>
          {cities.map((c) => <option key={c.city} value={c.city}>{c.city} ({c.count})</option>)}
        </Select>
      </div>

      <MatchFinder base={base} course={filters.course === "any" ? "BCA" : filters.course} state={filters.state} city={filters.city} />

      <div className="mt-10 grid gap-8 lg:grid-cols-[240px_1fr]">
        <aside className="space-y-5" aria-label="Filters">
          <Field label="Maximum programme fee">
            <Select value={filters.maxFee} onChange={(e) => set("maxFee", e.target.value)}>
              <option value="">Any</option>
              <option value="1.5">Up to ₹1.5 lakh</option>
              <option value="2.5">Up to ₹2.5 lakh</option>
              <option value="3">Up to ₹3 lakh</option>
              <option value="4">Up to ₹4 lakh</option>
            </Select>
          </Field>
          <Field label="Institution type">
            <Select value={filters.type} onChange={(e) => set("type", e.target.value)}>
              <option value="">All</option>
              <option value="university">University</option>
              <option value="affiliated-college">Affiliated college</option>
            </Select>
          </Field>
          <Field label="Ownership">
            <Select value={filters.ownership} onChange={(e) => set("ownership", e.target.value)}>
              <option value="">Government and private</option>
              <option value="government">Government</option>
              <option value="private">Private</option>
            </Select>
          </Field>
          <Field label="Accreditation">
            <Select value={filters.accreditation} onChange={(e) => set("accreditation", e.target.value)}>
              <option value="">Any</option>
              <option value="NAAC A+">NAAC A+</option>
              <option value="NAAC A">NAAC A or above</option>
              <option value="NAAC B++">NAAC B++</option>
            </Select>
          </Field>
          <div className="space-y-3">
            <Toggle checked={filters.hasPlacementData} onChange={(v) => set("hasPlacementData", v)} label="Has placement data" />
            <Toggle checked={filters.excludeWomenOnly} onChange={(v) => set("excludeWomenOnly", v)} label="Hide women-only colleges" />
          </div>
          <p className="text-xs text-slate">Colleges from across India, with every figure linked to its source.</p>
        </aside>

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate">{list.data ? `${list.data.total.toLocaleString("en-IN")} ${list.data.total === 1 ? "college" : "colleges"}${near ? " within 400 km of you" : ""}${list.isFetching ? ", updating…" : ""}` : " "}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant={near ? "primary" : "outline"} loading={locating} onClick={findNearMe}><MapPin className="h-4 w-4" /> {near ? "Near me: on" : "Near me"}</Button>
              <label htmlFor="sort" className="text-sm text-slate">
                Sort by
              </label>
              <Select id="sort" className="h-9 w-48" value={filters.sort} onChange={(e) => set("sort", e.target.value)}>
                <option value="relevance">{near ? "Nearest first" : "Most complete data"}</option>
                <option value="name">Name</option>
                <option value="fee-asc">Fee, low to high</option>
                <option value="fee-desc">Fee, high to low</option>
                <option value="median-desc">Median package</option>
                <option value="accreditation">Accreditation</option>
              </Select>
            </div>
          </div>
          {locError && <p className="mb-3 text-sm text-danger">{locError}</p>}
          {list.isLoading && <LoadingRows rows={5} />}
          <ErrorNote error={list.error} />
          {list.data?.results.length === 0 && <EmptyState title="No colleges match these filters" body={`We don't have ${filters.course === "any" ? "" : `${filters.course} `}colleges for this filter yet. Try another state, raise the fee limit or clear a filter.`} />}
          {list.data && list.data.results.length > 0 && (
            <div className="panel overflow-hidden">
              <table className="table-base">
                <thead>
                  <tr>
                    <th className="w-10"><span className="sr-only">Compare</span></th>
                    <th>College</th>
                    <th className="text-right">Programme fee</th>
                    <th className="hidden text-right md:table-cell">Median package</th>
                    <th className="hidden lg:table-cell">Accreditation</th>
                  </tr>
                </thead>
                <tbody>
                  {list.data.results.map((c) => (
                    <tr key={c.id} className="hover:bg-stone-50/60">
                      <td>
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-[#6555E2]"
                          checked={compare.has(c.id)}
                          disabled={!compare.has(c.id) && compare.full}
                          onChange={() => compare.toggle(c.id)}
                          aria-label={`Add ${c.name} to comparison`}
                        />
                      </td>
                      <td>
                        <Link to={`${base}/colleges/${c.slug}`} className="font-semibold text-ink hover:text-brand">
                          {c.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate">
                          {c.city}, {c.state}{typeof c.distanceKm === "number" ? ` (about ${c.distanceKm} km away)` : ""}. {c.ownership === "government" ? "Government" : "Private"} {c.institutionType === "university" ? "university" : "college"}
                          {c.womenOnly && ", women only"}
                        </p>
                        {c.conflicts.length > 0 && (
                          <p className="mt-1 inline-flex items-center gap-1 text-xs text-danger">
                            <AlertTriangle className="h-3 w-3" /> Sources disagree on {c.conflicts.join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="num text-right">
                        <span className="font-semibold text-ink">{inr(c.programmeFee)}</span>
                        {c.programmeFeeDerived && <p className="text-2xs text-brand">annual × years</p>}
                      </td>
                      <td className="num hidden text-right md:table-cell">
                        {c.medianLPA !== null ? lpa(c.medianLPA) : <span className="text-slate">—</span>}
                      </td>
                      <td className="hidden lg:table-cell">{c.accreditation ?? <span className="text-slate-300">Not listed</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <p className="text-sm text-slate">Page {page} of {pages}</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}><ChevronLeft className="h-4 w-4" /> Previous</Button>
                <Button size="sm" variant="outline" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages}>Next <ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
          <div className="mt-4">
            <SourceLegend />
          </div>
          <p className="mt-2 text-xs text-slate">Most figures are reported by third-party education portals and are not yet verified against official college pages. Open a college to see each source.</p>
        </div>
      </div>
    </div>
  );
}

function MatchFinder({ base, course, state, city }: { base: string; course: string; state: string; city: string }) {
  const { signedIn, me } = useAuth();
  const p = me?.profile;
  const [open, setOpen] = useState(true);
  const [form, setForm] = useState({
    budget: p?.financial.totalEducationBudget ? String(p.financial.totalEducationBudget / 100000) : "3",
    class12: p?.academic.class12Percent ? String(p.academic.class12Percent) : "78",
    city: city || p?.location?.city || "",
    includeHostel: p?.financial.needsHostel ?? false,
    priority: "placements",
    request: "",
  });
  const weights: Record<string, Record<string, number>> = {
    placements: { budget: 30, placements: 45, accreditation: 15, location: 10 },
    fees: { budget: 55, placements: 25, accreditation: 10, location: 10 },
    balanced: { budget: 35, placements: 35, accreditation: 15, location: 15 },
  };
  const m = useMutation({
    mutationFn: () =>
      post<RecResult>("/recommendations/colleges", {
        course,
        state: state || null,
        budgetTotal: Number(form.budget) * 100000,
        class12Percent: Number(form.class12),
        preferredCity: form.city || null,
        includeHostel: form.includeHostel,
        weights: weights[form.priority],
        request: form.request || undefined,
      }),
  });
  const narrative = m.data?.narrative;
  const byId = new Map(narrative?.colleges.map((c) => [c.collegeId, c]) ?? []);

  return (
    <Panel className="border-brand/20">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span>
          <span className="flex items-center gap-2 font-sans text-base font-bold text-ink">
            <Sparkles className="h-4 w-4 text-brand" /> Find my best matches
          </span>
          <span className="mt-0.5 block text-sm text-slate">Rank {course} colleges{state ? ` in ${state}` : " across India"} against your budget, marks and priorities. The scoring formula is shown for every result.</span>
        </span>
        <ChevronDown className={cx("h-5 w-5 text-slate transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <form
          className="mt-5 grid gap-4 md:grid-cols-5"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <Field label="Total budget (₹ lakh)">
            <Input type="number" min="0.5" step="0.5" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} />
          </Field>
          <Field label="Class 12 %">
            <Input type="number" min="0" max="100" value={form.class12} onChange={(e) => setForm({ ...form, class12: e.target.value })} />
          </Field>
          <Field label="Preferred city">
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
          <Field label="What matters most">
            <Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              <option value="placements">Placements</option>
              <option value="fees">Lower fees</option>
              <option value="balanced">Balanced</option>
            </Select>
          </Field>
          <div className="flex items-end">
            <Button type="submit" className="w-full" loading={m.isPending}>
              Rank colleges
            </Button>
          </div>
          <div className="md:col-span-5 flex flex-wrap items-center gap-5">
            <Toggle checked={form.includeHostel} onChange={(v) => setForm({ ...form, includeHostel: v })} label="Include hostel in cost" />
            <Input className="h-9 flex-1 min-w-[16rem]" placeholder="Anything else? e.g. I want strong coding culture and internships" value={form.request} onChange={(e) => setForm({ ...form, request: e.target.value })} />
          </div>
        </form>
      )}
      <ErrorNote error={m.error} className="mt-4" />
      {m.data && (
        <div className="mt-6 border-t border-stone pt-6">
          {m.data.aiStatus === "used" && narrative && <p className="mb-5 max-w-prose text-[1.05rem] leading-relaxed text-ink">{narrative.overview}</p>}
          {m.data.aiStatus === "sign-in-required" && <p className="mb-4 text-sm text-slate">{signedIn ? "" : "Sign in to get an AI explanation of each match. "}Scores below are calculated without AI.</p>}
          {m.data.aiStatus === "not-configured" && <p className="mb-4 text-sm text-slate">AI explanations are off on this server. Scores below are calculated without AI.</p>}
          <ol className="divide-y divide-stone">
            {m.data.results.slice(0, 6).map((r, i) => (
              <RecRow key={r.summary.id} rank={i + 1} r={r} ai={byId.get(r.summary.id)} base={base} />
            ))}
          </ol>
          <details className="mt-4 text-xs text-slate">
            <summary className="cursor-pointer font-semibold text-ink">How scores are calculated</summary>
            <p className="mt-2 max-w-prose">{m.data.method.description}</p>
            <p className="mt-1">
              Weights: budget {m.data.method.weights.budget}, placements {m.data.method.weights.placements}, accreditation {m.data.method.weights.accreditation}, location {m.data.method.weights.location}.
            </p>
          </details>
          <p className="mt-3 text-xs text-slate">{m.data.disclaimer}</p>
        </div>
      )}
    </Panel>
  );
}

function RecRow({ rank, r, ai, base }: { rank: number; r: RecResult["results"][0]; ai?: NonNullable<RecResult["narrative"]>["colleges"][0]; base: string }) {
  const [open, setOpen] = useState(rank === 1);
  const elig = r.match.eligibility;
  return (
    <li className="py-4">
      <div className="flex items-start gap-4">
        <span className="num w-6 pt-0.5 text-lg text-warn">{rank}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Link to={`${base}/colleges/${r.summary.slug}`} className="font-semibold text-ink hover:text-brand">
              {r.summary.name}
            </Link>
            <div className="flex items-center gap-3">
              <span className={cx("chip", elig === "eligible" ? "chip-forest" : elig === "below-published-minimum" ? "chip-rust" : "chip-neutral")}>
                {elig === "eligible" ? "Meets published minimum" : elig === "below-published-minimum" ? "Below published minimum" : "Minimum % not published"}
              </span>
              <span className="num text-right">
                <span className="text-xl font-semibold text-ink">{r.match.score ?? "—"}</span>
                <span className="text-xs text-slate">/100</span>
              </span>
            </div>
          </div>
          <p className="mt-0.5 text-xs text-slate">
            Based on {r.match.coverage.used} of {r.match.coverage.total} criteria. Estimated cost {inr(r.match.estimatedTotalCost)}.
          </p>
          {ai && <p className="mt-2 text-sm text-ink">{ai.headline}</p>}
          <button className="mt-2 text-xs font-semibold text-brand" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Hide breakdown" : "Show breakdown"}
          </button>
          {open && (
            <div className="mt-3 grid gap-4 md:grid-cols-2">
              <ul className="space-y-2">
                {r.match.criteria.map((c) => (
                  <li key={c.key} className="text-xs">
                    <span className="flex justify-between font-semibold text-ink">
                      <span>{c.label}</span>
                      <span className="num">{c.score === null ? (c.key === "eligibility" ? "" : "not scored") : `${c.score}${c.weight ? ` × ${c.weight}` : ""}`}</span>
                    </span>
                    <span className="text-slate">{c.explanation}</span>
                  </li>
                ))}
              </ul>
              {ai && (
                <div className="space-y-2 text-xs">
                  <p className="font-semibold text-success">Advantages</p>
                  <ul className="list-disc space-y-1 pl-4">{ai.advantages.map((a) => <li key={a}>{a}</li>)}</ul>
                  <p className="font-semibold text-danger">Drawbacks</p>
                  <ul className="list-disc space-y-1 pl-4">{ai.disadvantages.map((a) => <li key={a}>{a}</li>)}</ul>
                  <p className="text-slate">{ai.financialConsiderations}</p>
                  {ai.verifyBeforeApplying.length > 0 && <p className="text-warn">Verify: {ai.verifyBeforeApplying.join("; ")}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
