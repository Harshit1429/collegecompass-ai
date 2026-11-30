import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { patch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { PageHeader, Panel, PanelTitle, Progress } from "@/components/ui";

const DSA = [
  ["Arrays & strings", "Two pointers, sliding window, prefix sums"],
  ["Hashing", "Frequency maps, sets, grouping"],
  ["Recursion & backtracking", "Subsets, permutations, N-Queens"],
  ["Linked lists", "Reversal, fast/slow pointers, merging"],
  ["Stacks & queues", "Monotonic stack, next greater element"],
  ["Binary search", "On arrays and on the answer"],
  ["Sorting", "Merge sort, quick sort, custom comparators"],
  ["Trees", "Traversals, BST operations, lowest common ancestor"],
  ["Heaps", "Top-k, merging k lists, scheduling"],
  ["Graphs", "BFS, DFS, topological sort, shortest paths"],
  ["Greedy", "Intervals, activity selection"],
  ["Dynamic programming", "1D, 2D, knapsack, subsequences"],
  ["Bit manipulation", "Masks, XOR tricks"],
];
const APTITUDE = [
  ["apt:quant", "Quantitative aptitude", "Percentages, ratios, time and work, profit and loss"],
  ["apt:logical", "Logical reasoning", "Series, puzzles, seating, syllogisms"],
  ["apt:verbal", "Verbal ability", "Reading comprehension, grammar, sentence correction"],
  ["apt:timed", "Timed mock tests", "Full-length tests under time pressure"],
];
const CORE = [
  ["core:oop", "Object-oriented programming", "Four pillars, SOLID, design patterns basics"],
  ["core:dbms", "DBMS", "Normalisation, SQL queries, transactions, indexing"],
  ["core:os", "Operating systems", "Processes, threads, deadlocks, memory"],
  ["core:cn", "Computer networks", "OSI/TCP-IP, HTTP, DNS"],
  ["core:se", "Software engineering", "SDLC, agile, testing, version control"],
];

type Status = "not-started" | "in-progress" | "done";
const next: Record<Status, Status> = { "not-started": "in-progress", "in-progress": "done", done: "not-started" };

export default function Placement() {
  const { me } = useAuth();
  const qc = useQueryClient();
  const progress = me?.profile?.dsaProgress ?? {};
  const m = useMutation({ mutationFn: (v: { topic: string; status: Status }) => patch("/me/dsa", v), onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }) });
  const get = (k: string): Status => progress[k] ?? "not-started";
  const doneCount = (keys: string[]) => keys.filter((k) => get(k) === "done").length;

  const Topic = ({ k, title, sub }: { k: string; title: string; sub: string }) => {
    const st = get(k);
    return (
      <li>
        <button onClick={() => m.mutate({ topic: k, status: next[st] })} className="flex w-full items-start gap-3 py-3 text-left hover:bg-stone-50/60" aria-label={`${title}: ${st}. Click to change.`}>
          <span className={cx("mt-1 h-3.5 w-3.5 shrink-0 rounded-full border-2", st === "done" ? "border-success bg-success" : st === "in-progress" ? "border-brand bg-brand-50" : "border-stone")} />
          <span className="flex-1"><span className={cx("block text-sm font-semibold", st === "done" ? "text-slate" : "text-ink")}>{title}</span><span className="block text-xs text-slate">{sub}</span></span>
          <span className="text-2xs text-slate">{st === "done" ? "Done" : st === "in-progress" ? "In progress" : ""}</span>
        </button>
      </li>
    );
  };

  return (
    <div>
      <PageHeader title="Placement preparation" lead="Track the three things campus and off-campus tests check: problem solving, aptitude and core subjects. Click a topic to move it through not started, in progress and done." actions={<Link to="/app/interview" className="btn-primary">Practise interviews</Link>} />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel>
          <PanelTitle sub="Recommended order: top to bottom. Practise problems by pattern, not by count.">Data structures & algorithms</PanelTitle>
          <Progress label="Topics done" value={doneCount(DSA.map(([t]) => t))} max={DSA.length} tone="gold" />
          <ul className="mt-3 divide-y divide-stone">{DSA.map(([t, s]) => <Topic key={t} k={t} title={t} sub={s} />)}</ul>
          <p className="mt-3 text-xs text-slate">Free practice: <a className="link" href="https://neetcode.io/roadmap" target="_blank" rel="noreferrer">NeetCode roadmap</a>, <a className="link" href="https://nptel.ac.in/courses" target="_blank" rel="noreferrer">NPTEL DSA courses</a>.</p>
        </Panel>
        <div className="space-y-6">
          <Panel>
            <PanelTitle>Aptitude</PanelTitle>
            <Progress label="Sections done" value={doneCount(APTITUDE.map(([k]) => k))} max={APTITUDE.length} />
            <ul className="mt-3 divide-y divide-stone">{APTITUDE.map(([k, t, s]) => <Topic key={k} k={k} title={t} sub={s} />)}</ul>
          </Panel>
          <Panel>
            <PanelTitle>Core subjects</PanelTitle>
            <Progress label="Subjects revised" value={doneCount(CORE.map(([k]) => k))} max={CORE.length} tone="teal" />
            <ul className="mt-3 divide-y divide-stone">{CORE.map(([k, t, s]) => <Topic key={k} k={k} title={t} sub={s} />)}</ul>
          </Panel>
          <Panel className="bg-parchment/50">
            <p className="text-sm">Communication matters in every round. Use <Link to="/app/interview" className="link">interview practice</Link> to get feedback on how you explain answers in English, and HR questions to rehearse your introduction.</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
