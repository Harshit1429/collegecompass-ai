import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import { ArrowUp, MessageCircle, RotateCcw, X } from "lucide-react";
import { post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { ErrorNote } from "@/components/ui";

interface Source { id: string; type: string; title: string; url?: string; route?: string }
interface Msg { role: "user" | "assistant"; content: string; mode?: "ai" | "search"; sources?: Source[]; actions?: { label: string; route: string }[]; missing?: string[] }
interface Reply { mode: "ai" | "search"; answer: string; sources: Source[]; actions: { label: string; route: string }[]; missing: string[]; signedIn: boolean }

const KEY = "cc.quickChat";

/** Suggestions depend on the page the student is looking at. */
function starters(path: string): string[] {
  if (/\/colleges\/[a-z0-9-]+/.test(path)) return ["Is this college good for placements?", "What's the total cost including hostel?", "What do I need for admission here?"];
  if (/course-finder/.test(path)) return ["What's the difference between BCA and BSc CS?", "Is BTech worth it if I'm weak in maths?", "Which course is best for becoming a developer?"];
  if (/compare/.test(path)) return ["Which of these colleges is cheapest?", "How should I read the cost ÷ package ratio?"];
  if (/courses/.test(path)) return ["Find free courses to learn React", "Which certificate is worth paying for?"];
  if (/\/app\/(journey|roadmap)/.test(path)) return ["What should I learn next?", "How do I fit learning into 2 hours a day?"];
  if (/opportunities|interview|placement/.test(path)) return ["How do I prepare for my first internship?", "What do campus interviews ask BCA students?"];
  return ["Which course should I choose after Class 12?", "BCA colleges in Jaipur under ₹2.5 lakh", "What can I do after BCA?"];
}

export function ChatWidget() {
  const { pathname } = useLocation();
  const { signedIn } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Msg[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  const end = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      /* storage unavailable */
    }
  }, [messages]);
  useEffect(() => {
    if (open) {
      end.current?.scrollIntoView({ block: "end" });
      inputRef.current?.focus();
    }
  }, [open, messages.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ask = useMutation({
    mutationFn: (question: string) =>
      post<Reply>("/assistant/quick", { question, page: pathname, history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) })) }),
    onMutate: (q) => setMessages((m) => [...m, { role: "user", content: q }]),
    onSuccess: (r) => setMessages((m) => [...m, { role: "assistant", content: r.answer, mode: r.mode, sources: r.sources, actions: r.actions, missing: r.missing }]),
    onError: () => setMessages((m) => m.slice(0, -1)),
  });
  const send = (q: string) => {
    const t = q.trim();
    if (t.length < 2 || ask.isPending) return;
    ask.mutate(t);
    setInput("");
  };

  // The full assistant page and onboarding already have their own focus.
  if (pathname === "/app/assistant" || pathname === "/app/onboarding") return null;
  const inApp = pathname.startsWith("/app");
  const to = (route: string) => (inApp && !route.startsWith("/app") && /^\/(colleges|compare|courses|course-finder)/.test(route) ? `/app${route}` : route);

  return (
    <>
      {open && (
        <section
          role="dialog"
          aria-label="CollegeCompass assistant"
          className="fixed bottom-24 right-4 z-[60] flex h-[min(600px,calc(100vh-8rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-md border border-stone bg-white shadow-pop sm:right-6"
        >
          <header className="flex items-center justify-between bg-navy px-4 py-3 text-ivory">
            <div>
              <p className="text-sm font-semibold">Ask CollegeCompass</p>
              <p className="text-2xs text-ivory/60">Knows the page you're on{signedIn ? " and your profile" : ""}</p>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button onClick={() => setMessages([])} className="rounded p-1.5 text-ivory/70 hover:bg-ivory/10 hover:text-ivory" aria-label="Start a new chat" title="New chat">
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button onClick={() => setOpen(false)} className="rounded p-1.5 text-ivory/70 hover:bg-ivory/10 hover:text-ivory" aria-label="Close assistant">
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
            {messages.length === 0 && (
              <div>
                <p className="font-serif text-lg leading-snug text-navy">How can I help?</p>
                <p className="mt-1 text-xs text-slate">Ask about colleges, courses, fees or careers. Answers link to their sources.</p>
                <div className="mt-4 space-y-2">
                  {starters(pathname).map((s) => (
                    <button key={s} onClick={() => send(s)} className="block w-full rounded border border-stone px-3 py-2 text-left text-[13px] text-ink hover:border-navy">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <p key={i} className="ml-auto max-w-[85%] rounded-md bg-navy px-3 py-2 text-[13.5px] text-ivory">{m.content}</p>
              ) : (
                <div key={i} className="max-w-[95%]">
                  {m.mode === "search" && <span className="chip-gold mb-1.5">Search results, AI not connected</span>}
                  <div className="prose-cc text-[13.5px] leading-relaxed text-ink"><ReactMarkdown>{m.content}</ReactMarkdown></div>
                  {m.sources && m.sources.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {m.sources.map((s) =>
                        s.route ? (
                          <Link key={s.id} to={to(s.route)} onClick={() => setOpen(false)} className="chip-neutral max-w-full truncate hover:text-navy">{s.title}</Link>
                        ) : s.url ? (
                          <a key={s.id} href={s.url} target="_blank" rel="noreferrer" className="chip-neutral max-w-full truncate hover:text-navy">{s.title}</a>
                        ) : (
                          <span key={s.id} className="chip-neutral">{s.title}</span>
                        ),
                      )}
                    </div>
                  )}
                  {m.missing && m.missing.length > 0 && <p className="mt-1.5 text-2xs text-bronze">Not in CollegeCompass data yet: {m.missing.join("; ")}</p>}
                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.actions.slice(0, 3).map((a) => (
                        <Link key={a.route + a.label} to={to(a.route)} onClick={() => setOpen(false)} className="btn-outline btn-sm h-7 px-2.5 text-xs">{a.label}</Link>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
            {ask.isPending && (
              <p className="flex items-center gap-2 text-xs text-slate">
                <span className="flex gap-1" aria-hidden>
                  {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" style={{ animationDelay: `${d * 150}ms` }} />)}
                </span>
                Checking CollegeCompass data
              </p>
            )}
            <ErrorNote error={ask.error} />
            <div ref={end} />
          </div>

          {!signedIn && messages.length > 0 && (
            <p className="border-t border-stone bg-stone-50 px-4 py-2 text-2xs text-slate">
              <Link to="/register" className="link" onClick={() => setOpen(false)}>Create a free account</Link> for answers based on your marks, year and goals.
            </p>
          )}
          <form className="flex items-end gap-2 border-t border-stone p-2.5" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder="Type your question"
              aria-label="Your question"
              className="max-h-28 min-h-[40px] flex-1 resize-none rounded border border-stone px-3 py-2 text-sm outline-none focus:border-teal"
            />
            <button type="submit" disabled={input.trim().length < 2 || ask.isPending} className="btn-primary h-10 w-10 px-0" aria-label="Send">
              <ArrowUp className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close assistant" : "Ask CollegeCompass"}
        className={cx(
          "fixed bottom-5 right-4 z-[60] inline-flex h-14 items-center gap-2 rounded-full bg-navy pl-4 pr-5 text-sm font-semibold text-ivory shadow-pop transition-colors hover:bg-navy-700 sm:right-6",
          open && "pr-4",
        )}
      >
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5 text-gold" />}
        {!open && <span className="hidden sm:inline">Ask CollegeCompass</span>}
      </button>
    </>
  );
}
