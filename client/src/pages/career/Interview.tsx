import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { Button, ErrorNote, Field, Input, PageHeader, Panel, Select, Textarea } from "@/components/ui";

interface Q { id: string; type: string; difficulty: string; question: string; whatGoodLooksLike: string }
interface Feedback { overall: string; strengths: string[]; improvements: string[]; improvedAnswer: string; communicationTips: string[] }
const TYPES = ["technical", "coding", "hr", "aptitude"] as const;

export default function Interview() {
  const { me } = useAuth();
  const [role, setRole] = useState(me?.profile?.career.targetRoles?.[0] ?? "Full-stack developer");
  const [company, setCompany] = useState("");
  const [types, setTypes] = useState<string[]>(["technical", "hr"]);
  const [count, setCount] = useState(5);
  const gen = useMutation({ mutationFn: () => post<{ role: string; company: string | null; note: string; questions: Q[] }>("/interview/questions", { role, company: company || null, types, count }) });

  return (
    <div>
      <PageHeader title="Interview practice" lead="Generate practice questions for a role, answer them in your own words, and get specific feedback on content and communication." />
      <Panel>
        <form className="grid gap-4 md:grid-cols-[1fr_1fr_120px]" onSubmit={(e) => { e.preventDefault(); gen.mutate(); }}>
          <Field label="Role"><Input value={role} onChange={(e) => setRole(e.target.value)} /></Field>
          <Field label="Company" hint="Optional. Questions are practice in that style, not the company's actual paper."><Input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. LTIMindtree" /></Field>
          <Field label="Questions"><Select value={count} onChange={(e) => setCount(Number(e.target.value))}>{[3, 5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
          <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {TYPES.map((t) => (
                <button type="button" key={t} aria-pressed={types.includes(t)} onClick={() => setTypes((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}
                  className={cx("rounded border px-3 py-1.5 text-[13px] capitalize", types.includes(t) ? "border-navy bg-navy text-ivory" : "border-stone bg-white")}>{t === "hr" ? "HR" : t}</button>
              ))}
            </div>
            <Button type="submit" loading={gen.isPending} disabled={!types.length || role.length < 2}>Generate questions</Button>
          </div>
        </form>
        <ErrorNote error={gen.error} className="mt-3" />
      </Panel>
      {gen.data && (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-slate">{gen.data.note}</p>
          {gen.data.questions.map((q, i) => <QuestionCard key={q.id} q={q} i={i} role={role} />)}
        </div>
      )}
    </div>
  );
}

function QuestionCard({ q, i, role }: { q: Q; i: number; role: string }) {
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const fb = useMutation({ mutationFn: () => post<Feedback>("/interview/feedback", { question: q.question, answer, role }) });
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="num font-serif text-lg text-bronze">{i + 1}</span>
        <span className="chip-neutral capitalize">{q.type === "hr" ? "HR" : q.type}</span>
        <span className={cx("chip", q.difficulty === "hard" ? "chip-rust" : q.difficulty === "medium" ? "chip-gold" : "chip-forest")}>{q.difficulty}</span>
      </div>
      <p className="mt-2 font-serif text-lg leading-snug text-navy">{q.question}</p>
      <Textarea className="mt-4" rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Type your answer the way you would say it" aria-label="Your answer" />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => fb.mutate()} loading={fb.isPending} disabled={answer.trim().length < 10}>Get feedback</Button>
        <Button size="sm" variant="ghost" onClick={() => setShowHint((s) => !s)}>{showHint ? "Hide" : "What a good answer covers"}</Button>
      </div>
      {showHint && <p className="mt-3 rounded bg-parchment/70 p-3 text-sm">{q.whatGoodLooksLike}</p>}
      <ErrorNote error={fb.error} className="mt-3" />
      {fb.data && (
        <div className="mt-4 grid gap-4 border-t border-stone pt-4 text-sm md:grid-cols-2">
          <div>
            <span className={cx("chip", fb.data.overall === "strong" ? "chip-forest" : fb.data.overall === "good" ? "chip-gold" : "chip-rust")}>{fb.data.overall === "needs-work" ? "Needs work" : fb.data.overall}</span>
            <p className="mt-3 text-xs font-semibold text-forest">Strengths</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">{fb.data.strengths.map((s) => <li key={s}>{s}</li>)}</ul>
            <p className="mt-3 text-xs font-semibold text-rust">Improve</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">{fb.data.improvements.map((s) => <li key={s}>{s}</li>)}</ul>
            <p className="mt-3 text-xs font-semibold text-navy">Communication</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">{fb.data.communicationTips.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
          <div className="rounded bg-stone-50 p-4">
            <p className="text-xs font-semibold text-navy">A stronger version</p>
            <p className="mt-2 whitespace-pre-line">{fb.data.improvedAnswer}</p>
          </div>
        </div>
      )}
    </Panel>
  );
}
