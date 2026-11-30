import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Check, ExternalLink, HelpCircle, X } from "lucide-react";
import { get } from "@/lib/api";
import { cx } from "@/lib/format";
import { ErrorNote, LoadingRows, PageHeader, Panel, PanelTitle, Select, Toggle } from "@/components/ui";

interface Scholarship {
  id: string; name: string; provider: string; amount: string; amountPerYearInr: number | null; level: string[]; who: string; eligibility: string[];
  criteria: { girlsOnly?: boolean; disability?: boolean; maxFamilyIncomeInr?: number; minClass12Percentile?: number; technicalOnly?: boolean };
  documents: string[]; applyAt: string; sources: { label: string; url: string }[]; window: string;
}

type Verdict = "likely" | "check" | "not";

/** Self-check runs in the browser only; answers are not saved anywhere. */
function check(s: Scholarship, a: { girl: boolean; disability: boolean; income: string; percentile: string; technical: string }): { verdict: Verdict; reasons: string[] } {
  const reasons: string[] = [];
  let verdict: Verdict = "likely";
  const fail = (r: string) => { verdict = "not"; reasons.push(r); };
  const unsure = (r: string) => { if (verdict !== "not") verdict = "check"; reasons.push(r); };
  if (s.criteria.girlsOnly && !a.girl) fail("Only for girl students");
  if (s.criteria.disability && !a.disability) fail("Only for students with a disability of 40% or more");
  if (s.criteria.maxFamilyIncomeInr) {
    if (!a.income) unsure(`Family income must be up to ₹${(s.criteria.maxFamilyIncomeInr / 100000).toFixed(1)} lakh`);
    else if (Number(a.income) > s.criteria.maxFamilyIncomeInr) fail(`Family income above ₹${(s.criteria.maxFamilyIncomeInr / 100000).toFixed(1)} lakh`);
  }
  if (s.criteria.minClass12Percentile) {
    if (a.percentile === "unknown") unsure("Needs Class 12 marks above the 80th percentile of your board and stream");
    else if (a.percentile === "no") fail("Needs Class 12 marks above the 80th percentile");
  }
  if (s.criteria.technicalOnly) {
    if (a.technical === "unknown") unsure("Your programme must be AICTE-approved (BTech, and BCA/BBA/MCA/MBA at many institutions)");
    else if (a.technical === "no") fail("Only for AICTE-approved technical programmes");
  }
  return { verdict, reasons };
}

const BADGE: Record<Verdict, { label: string; cls: string; icon: typeof Check }> = {
  likely: { label: "You may be eligible", cls: "chip-forest", icon: Check },
  check: { label: "Check one condition", cls: "chip-gold", icon: HelpCircle },
  not: { label: "Not eligible on your answers", cls: "chip-rust", icon: X },
};

export default function Scholarships() {
  const q = useQuery({ queryKey: ["scholarships"], queryFn: () => get<{ results: Scholarship[]; checkedOn: string; portals: { label: string; url: string }[] }>("/scholarships") });
  const [a, setA] = useState({ girl: false, disability: false, income: "", percentile: "unknown", technical: "unknown" });
  const rows = (q.data?.results ?? []).map((s) => ({ s, ...check(s, a) })).sort((x, y) => ["likely", "check", "not"].indexOf(x.verdict) - ["likely", "check", "not"].indexOf(y.verdict));

  return (
    <div>
      <PageHeader title="Scholarships" lead="National scholarships from official scheme documents. Answer a few questions to see which ones you may qualify for. Your answers stay in your browser." />
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Panel className="self-start lg:sticky lg:top-24">
          <PanelTitle sub="Not saved anywhere.">Quick eligibility check</PanelTitle>
          <div className="space-y-4">
            <Toggle checked={a.girl} onChange={(v) => setA({ ...a, girl: v })} label="I'm a girl student" />
            <Toggle checked={a.disability} onChange={(v) => setA({ ...a, disability: v })} label="I have a disability of 40% or more" />
            <label className="block">
              <span className="label">Annual family income</span>
              <Select value={a.income} onChange={(e) => setA({ ...a, income: e.target.value })}>
                <option value="">Prefer not to say</option>
                <option value="250000">Up to ₹2.5 lakh</option>
                <option value="450000">₹2.5–4.5 lakh</option>
                <option value="800000">₹4.5–8 lakh</option>
                <option value="1000000">More than ₹8 lakh</option>
              </Select>
            </label>
            <label className="block">
              <span className="label">Class 12 marks in the top 20% of your board?</span>
              <Select value={a.percentile} onChange={(e) => setA({ ...a, percentile: e.target.value })}>
                <option value="unknown">Not sure</option><option value="yes">Yes</option><option value="no">No</option>
              </Select>
            </label>
            <label className="block">
              <span className="label">Is your programme AICTE-approved?</span>
              <Select value={a.technical} onChange={(e) => setA({ ...a, technical: e.target.value })}>
                <option value="unknown">Not sure</option><option value="yes">Yes</option><option value="no">No</option>
              </Select>
            </label>
          </div>
        </Panel>

        <div className="space-y-4">
          {q.isLoading && <LoadingRows rows={3} />}
          <ErrorNote error={q.error} />
          {rows.map(({ s, verdict, reasons }) => {
            const B = BADGE[verdict];
            return (
              <Panel key={s.id} className={cx(verdict === "not" && "opacity-75")}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg">{s.name}</h2>
                    <p className="text-xs text-slate">{s.provider}. {s.level.join(", ")}.</p>
                  </div>
                  <span className={B.cls}><B.icon className="h-3 w-3" />{B.label}</span>
                </div>
                <p className="mt-3 inline-block rounded-xl bg-brand-50 px-3 py-1.5 text-sm font-bold text-brand-700">{s.amount}</p>
                <p className="mt-3 text-sm">{s.who}</p>
                {reasons.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-warn">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
                  <div><p className="text-xs font-bold text-ink">Eligibility</p><ul className="mt-1 list-disc space-y-1 pl-4 text-slate">{s.eligibility.map((e) => <li key={e}>{e}</li>)}</ul></div>
                  <div><p className="text-xs font-bold text-ink">Documents to keep ready</p><ul className="mt-1 list-disc space-y-1 pl-4 text-slate">{s.documents.map((e) => <li key={e}>{e}</li>)}</ul></div>
                </div>
                <p className="mt-3 text-xs text-slate">{s.window}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <a href={s.applyAt} target="_blank" rel="noreferrer" className="btn-primary btn-sm">Apply on NSP <ExternalLink className="h-3.5 w-3.5" /></a>
                  {s.sources.map((src) => <a key={src.url} href={src.url} target="_blank" rel="noreferrer" className="link text-xs">{src.label}</a>)}
                </div>
              </Panel>
            );
          })}
          {q.data && (
            <Panel className="bg-brand-50/60">
              <p className="text-sm">State governments run many more scholarships (for example post-matric schemes by category and state merit awards). Search them on {q.data.portals.map((p, i) => <span key={p.url}>{i > 0 && " and "}<a href={p.url} target="_blank" rel="noreferrer" className="link">{p.label}</a></span>)}. Use the <Link to="/app/finance" className="link">financial planner</Link> to see how a scholarship changes your total cost.</p>
              <p className="mt-2 text-xs text-slate">Checked against official documents on {q.data.checkedOn}. Amounts and limits can change each year; confirm on the current notice before applying.</p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
