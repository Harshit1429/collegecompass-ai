import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import { ArrowUp, Plus } from "lucide-react";
import { get, post } from "@/lib/api";
import { cx, relative } from "@/lib/format";
import { Button, ErrorNote, PageHeader, Textarea } from "@/components/ui";

interface Msg { role: "user" | "assistant"; content: string; at: string; sources?: { id: string; type: string; title: string; url?: string }[]; suggestedActions?: { label: string; route: string }[]; missingInformation?: string[] }
const STARTERS = [
  "I'm in the second year of BCA. What skills should I learn?",
  "I've completed HTML, CSS and JavaScript. What should I learn next?",
  "Find free courses to learn React.",
  "Which BCA colleges in Jaipur are under ₹2.5 lakh?",
  "Should I pursue MCA after BCA?",
  "Compare Full Stack Open and The Odin Project.",
];

export default function Assistant() {
  const qc = useQueryClient();
  const [cid, setCid] = useState<string | undefined>();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const convos = useQuery({ queryKey: ["conversations"], queryFn: () => get<{ results: { id: string; title: string; updatedAt: string }[] }>("/assistant/conversations") });
  const ask = useMutation({
    mutationFn: (question: string) => post<{ conversationId: string; message: Msg }>("/assistant/ask", { question, conversationId: cid }),
    onMutate: (question) => setMessages((m) => [...m, { role: "user", content: question, at: new Date().toISOString() }]),
    onSuccess: (r) => { setCid(r.conversationId); setMessages((m) => [...m, r.message]); qc.invalidateQueries({ queryKey: ["conversations"] }); },
    onError: () => setMessages((m) => m.slice(0, -1)),
  });
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, ask.isPending]);
  const open = async (id: string) => {
    const c = await get<{ id: string; messages: Msg[] }>(`/assistant/conversations/${id}`);
    setCid(c.id);
    setMessages(c.messages);
  };
  const send = (q: string) => { if (q.trim().length >= 2 && !ask.isPending) { ask.mutate(q.trim()); setInput(""); } };

  return (
    <div>
      <PageHeader title="Assistant" lead="Ask anything about colleges, courses, skills or careers. Answers draw on your profile and CollegeCompass data, with sources." />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block">
          <Button variant="outline" size="sm" className="w-full" onClick={() => { setCid(undefined); setMessages([]); }}><Plus className="h-3.5 w-3.5" /> New conversation</Button>
          <ul className="mt-4 space-y-1">
            {convos.data?.results.map((c) => (
              <li key={c.id}><button onClick={() => open(c.id)} className={cx("w-full rounded px-2.5 py-2 text-left text-[13px]", cid === c.id ? "bg-parchment text-navy" : "text-slate hover:bg-parchment/60")}><span className="line-clamp-2">{c.title}</span><span className="text-2xs text-slate">{relative(c.updatedAt)}</span></button></li>
            ))}
          </ul>
        </aside>
        <div className="panel flex min-h-[60vh] flex-col">
          <div className="flex-1 space-y-6 overflow-y-auto p-5 sm:p-6" aria-live="polite">
            {messages.length === 0 && (
              <div>
                <p className="font-serif text-xl text-navy">What would you like to figure out?</p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {STARTERS.map((s) => <button key={s} onClick={() => send(s)} className="rounded border border-stone p-3 text-left text-sm text-ink hover:border-navy">{s}</button>)}
                </div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={cx("max-w-[85%]", m.role === "user" ? "ml-auto" : "")}>
                {m.role === "user" ? (
                  <p className="rounded-md bg-navy px-4 py-2.5 text-sm text-ivory">{m.content}</p>
                ) : (
                  <div>
                    <div className="prose-cc text-[15px] text-ink"><ReactMarkdown>{m.content}</ReactMarkdown></div>
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.sources.map((s) => {
                          const internal = s.type === "college" ? `/app/colleges/${s.id.split(":")[1]}` : s.type === "course" ? `/app/courses/${s.id.split(":")[1]}` : null;
                          return internal ? <Link key={s.id} to={internal} className="chip-neutral hover:text-navy">{s.title}</Link> : s.url ? <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="chip-neutral hover:text-navy">{s.title}</a> : <span key={s.id} className="chip-neutral">{s.title}</span>;
                        })}
                      </div>
                    )}
                    {m.missingInformation && m.missingInformation.length > 0 && <p className="mt-2 text-xs text-bronze">Not in CollegeCompass data yet: {m.missingInformation.join("; ")}</p>}
                    {m.suggestedActions && m.suggestedActions.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">{m.suggestedActions.map((a) => <Link key={a.route + a.label} to={a.route} className="btn-outline btn-sm">{a.label}</Link>)}</div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {ask.isPending && <p className="text-sm text-slate">Looking through your profile and our data…</p>}
            <ErrorNote error={ask.error} />
            <div ref={end} />
          </div>
          <form className="flex items-end gap-2 border-t border-stone p-3" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <Textarea rows={2} className="resize-none border-0 focus:ring-0" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }} placeholder="Ask a question. Enter to send, Shift+Enter for a new line." aria-label="Message" />
            <Button type="submit" aria-label="Send" disabled={input.trim().length < 2} loading={ask.isPending}><ArrowUp className="h-4 w-4" /></Button>
          </form>
        </div>
      </div>
    </div>
  );
}
