import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Trash2 } from "lucide-react";
import { get, post, put } from "@/lib/api";
import { inr } from "@/lib/format";
import { AXIS, GRID, SERIES, TOOLTIP } from "@/lib/chart";
import type { College, ResolvedFact } from "@/lib/types";
import { Button, ErrorNote, Field, Input, PageHeader, Panel, PanelTitle, Select } from "@/components/ui";

type Freq = "one-time" | "per-semester" | "per-year" | "per-month";
type Basis = "official" | "estimate" | "user-entered";
interface Item { label: string; amount: number; frequency: Freq; basis: Basis; sourceUrl?: string | null }
interface Result { total: number; totalScholarship: number; net: number; remaining: number; annualAverage: number; yearly: { year: number; gross: number; scholarship: number; net: number; semesters: number[] }[]; byBasis: { basis: Basis; total: number }[]; byItem: { label: string; basis: Basis; total: number }[]; roi: { costToMedianSalaryRatio: number; note: string } | null }

const BASIS_LABEL: Record<Basis, string> = { official: "Official", estimate: "Estimate / third-party", "user-entered": "Entered by you" };

export default function Finance() {
  const colleges = useQuery({ queryKey: ["colleges", "all"], queryFn: () => get<{ results: { id: string; name: string }[] }>("/colleges") });
  const saved = useQuery({ queryKey: ["finance-plan"], queryFn: () => get<{ plan: (Plan & { collegeId?: string }) | null }>("/finance/plan") });
  const [plan, setPlan] = useState<Plan>({ durationYears: 3, currentYear: 1, scholarshipPerYear: 0, annualMedianPackageLPA: null, items: [
    { label: "Books and stationery", amount: 6000, frequency: "per-year", basis: "estimate" },
    { label: "Examination fees", amount: 3000, frequency: "per-semester", basis: "estimate" },
    { label: "Learning resources and certificates", amount: 500, frequency: "per-month", basis: "user-entered" },
  ] });
  const [collegeId, setCollegeId] = useState("");
  useEffect(() => { if (saved.data?.plan) { setPlan(saved.data.plan); setCollegeId(saved.data.plan.collegeId ?? ""); } }, [saved.data]);
  const calc = useMutation({ mutationFn: (p: Plan) => post<{ result: Result }>("/finance/calculate", p) });
  const store = useMutation({ mutationFn: () => put("/finance/plan", { ...plan, collegeId: collegeId || undefined }) });
  useEffect(() => { const t = setTimeout(() => calc.mutate(plan), 250); return () => clearTimeout(t); }, [plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCollege = async (id: string) => {
    setCollegeId(id);
    if (!id) return;
    const d = await get<{ college: College; resolved: Record<string, ResolvedFact<number>> }>(`/colleges/${id}`);
    const fee = d.resolved.programmeFee;
    const hostel = d.resolved.hostelAnnual;
    const years = d.college.courses[0]?.durationYears ?? 3;
    const basisOf = (f: ResolvedFact<number>): Basis => (f.primary?.sourceCategory === "official" ? "official" : "estimate");
    const collegeItems: Item[] = [];
    if (fee.value) collegeItems.push({ label: `${d.college.shortName ?? d.college.name} programme fee`, amount: Math.round(fee.value / years), frequency: "per-year", basis: basisOf(fee), sourceUrl: fee.primary?.sourceUrl });
    if (hostel.value) collegeItems.push({ label: "Hostel and mess", amount: hostel.value, frequency: "per-year", basis: basisOf(hostel), sourceUrl: hostel.primary?.sourceUrl });
    setPlan((p) => ({
      ...p,
      durationYears: years,
      annualMedianPackageLPA: d.resolved.medianLPA.value ?? null,
      items: [...collegeItems, ...p.items.filter((i) => !i.label.endsWith("programme fee") && i.label !== "Hostel and mess")],
    }));
  };
  const setItem = (i: number, patch: Partial<Item>) => setPlan((p) => ({ ...p, items: p.items.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const r = calc.data?.result;

  return (
    <div>
      <PageHeader title="Financial planner" lead="Estimate the full cost of your degree year by year. Every line is marked as official, estimate or entered by you, so you know which numbers to double-check." actions={<Button variant="outline" onClick={() => store.mutate()} loading={store.isPending}>{store.isSuccess ? "Saved" : "Save plan"}</Button>} />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <Panel>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Start from a college"><Select value={collegeId} onChange={(e) => loadCollege(e.target.value)}><option value="">None</option>{colleges.data?.results.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Course length (years)"><Select value={plan.durationYears} onChange={(e) => setPlan({ ...plan, durationYears: Number(e.target.value), currentYear: Math.min(plan.currentYear, Number(e.target.value)) })}>{[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
            <Field label="You're in year"><Select value={plan.currentYear} onChange={(e) => setPlan({ ...plan, currentYear: Number(e.target.value) })}>{Array.from({ length: plan.durationYears }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>
          </div>
          <div className="mt-6 space-y-3">
            {plan.items.map((it, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 border-b border-stone pb-3 sm:grid-cols-[1.6fr_1fr_1fr_1fr_auto]">
                <Input className="col-span-2 h-9 sm:col-span-1" value={it.label} onChange={(e) => setItem(i, { label: e.target.value })} aria-label="Item" />
                <Input className="h-9 num" type="number" min={0} value={it.amount} onChange={(e) => setItem(i, { amount: Number(e.target.value) || 0 })} aria-label="Amount in rupees" />
                <Select className="h-9 text-[13px]" value={it.frequency} onChange={(e) => setItem(i, { frequency: e.target.value as Freq })} aria-label="Frequency"><option value="per-year">per year</option><option value="per-semester">per semester</option><option value="per-month">per month</option><option value="one-time">one-time</option></Select>
                <Select className="h-9 text-[13px]" value={it.basis} onChange={(e) => setItem(i, { basis: e.target.value as Basis })} aria-label="Basis"><option value="official">Official</option><option value="estimate">Estimate</option><option value="user-entered">My number</option></Select>
                <button onClick={() => setPlan({ ...plan, items: plan.items.filter((_, j) => j !== i) })} className="justify-self-end rounded p-2 text-slate hover:text-rust" aria-label={`Remove ${it.label}`}><Trash2 className="h-4 w-4" /></button>
                {it.sourceUrl && <a href={it.sourceUrl} target="_blank" rel="noreferrer" className="link col-span-full -mt-1 text-2xs">Source for this amount</a>}
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {["Transport", "Laptop", "Admission / registration fee", "Caution deposit"].map((l) => (
              <button key={l} className="chip-neutral hover:text-navy" onClick={() => setPlan({ ...plan, items: [...plan.items, { label: l, amount: 0, frequency: l.includes("fee") || l.includes("deposit") || l === "Laptop" ? "one-time" : "per-month", basis: "user-entered" }] })}>+ {l}</button>
            ))}
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="Scholarship per year (₹)"><Input type="number" min={0} value={plan.scholarshipPerYear} onChange={(e) => setPlan({ ...plan, scholarshipPerYear: Number(e.target.value) || 0 })} /></Field>
            <Field label="Reported median package (LPA)" hint="Optional, for the cost ratio. Filled from the college if available."><Input type="number" min={0} step={0.1} value={plan.annualMedianPackageLPA ?? ""} onChange={(e) => setPlan({ ...plan, annualMedianPackageLPA: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
          </div>
          <ErrorNote error={calc.error} className="mt-4" />
        </Panel>

        <div className="space-y-6">
          <Panel>
            <PanelTitle>Totals</PanelTitle>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
              <div><dt className="text-xs text-slate">Total degree cost</dt><dd className="num text-2xl font-semibold text-navy">{inr(r?.total)}</dd></div>
              <div><dt className="text-xs text-slate">After scholarship</dt><dd className="num text-2xl font-semibold text-forest">{inr(r?.net)}</dd></div>
              <div><dt className="text-xs text-slate">Average per year</dt><dd className="num text-lg font-semibold text-navy">{inr(r?.annualAverage)}</dd></div>
              <div><dt className="text-xs text-slate">Remaining from year {plan.currentYear}</dt><dd className="num text-lg font-semibold text-navy">{inr(r?.remaining)}</dd></div>
            </dl>
            {r?.roi && <p className="mt-4 border-t border-stone pt-3 text-sm"><span className="num font-semibold text-navy">{r.roi.costToMedianSalaryRatio}×</span> one year of the reported median package. <span className="text-xs text-slate">{r.roi.note}</span></p>}
          </Panel>
          <Panel>
            <PanelTitle sub="Semester amounts are half of each year's net cost.">Year by year</PanelTitle>
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={r?.yearly.map((y) => ({ name: `Year ${y.year}`, "You pay": y.net, Scholarship: y.scholarship })) ?? []}>
                  <CartesianGrid vertical={false} stroke={GRID} />
                  <XAxis dataKey="name" tick={AXIS} axisLine={false} tickLine={false} />
                  <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : `${Math.round(v / 1000)}k`)} width={44} />
                  <Tooltip {...TOOLTIP} formatter={(v) => inr(Number(v), { compact: false })} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="You pay" stackId="a" fill={SERIES[0]} stroke="#fff" strokeWidth={2} />
                  <Bar dataKey="Scholarship" stackId="a" fill={SERIES[2]} radius={[4, 4, 0, 0]} stroke="#fff" strokeWidth={2} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel>
            <PanelTitle>How sure are these numbers?</PanelTitle>
            <ul className="space-y-2 text-sm">
              {r?.byBasis.map((b) => (
                <li key={b.basis} className="flex justify-between"><span>{BASIS_LABEL[b.basis]}</span><span className="num font-semibold text-navy">{inr(b.total)}</span></li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-slate">Third-party fee figures are treated as estimates until verified on the official website.</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

type Plan = { durationYears: number; currentYear: number; scholarshipPerYear: number; annualMedianPackageLPA: number | null; items: Item[] };
