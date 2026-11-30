import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import type { Fact, ResolvedFact } from "@/lib/types";
import { cx, dateShort } from "@/lib/format";

const CATEGORY: Record<string, { label: string; cls: string }> = {
  official: { label: "Official source", cls: "bg-success" },
  aggregator: { label: "Third-party source", cls: "bg-brand" },
  derived: { label: "Calculated", cls: "bg-brand" },
  user: { label: "Entered by you", cls: "bg-slate" },
  unavailable: { label: "Not available", cls: "bg-stone" },
};

/**
 * Displays a value with a small provenance marker. Clicking the marker opens every source
 * behind the value, including disagreeing ones. This is the platform's trust signature.
 */
export function FactValue<T>({ fact, format, empty = "Not available", className }: { fact: ResolvedFact<T> | undefined; format: (v: T) => ReactNode; empty?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("keydown", k);
    };
  }, [open]);

  if (!fact || fact.value === null || fact.value === undefined) return <span className={cx("text-[15px] font-normal text-slate-300", className)}>{empty}</span>;
  const all = [fact.primary, ...fact.alternatives].filter(Boolean) as Fact<T>[];
  const basis = fact.derived ? "derived" : fact.basis;
  return (
    <span ref={ref} className={cx("relative inline-flex items-baseline gap-1.5", className)}>
      <span className="num">{format(fact.value)}</span>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex translate-y-[-1px] items-center gap-1 rounded-sm px-1 py-0.5 text-2xs font-semibold text-slate hover:bg-parchment hover:text-ink"
        title="See sources"
      >
        <span className={cx("h-1.5 w-1.5 rounded-full", CATEGORY[basis]?.cls ?? "bg-stone")} />
        {all.length > 1 ? `${all.length} sources` : "source"}
        {fact.conflict && <AlertTriangle className="h-3 w-3 text-danger" aria-label="Sources disagree" />}
      </button>
      {open && (
        <span id={id} role="dialog" className="absolute left-0 top-full z-30 mt-1.5 w-80 rounded-md border border-stone bg-white p-3 text-left text-xs font-normal leading-relaxed text-ink shadow-pop">
          {fact.conflict && (
            <span className="mb-2 flex gap-1.5 rounded-sm bg-danger-50 px-2 py-1.5 text-danger">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Sources disagree. The figure shown follows our source priority; check the official website.
            </span>
          )}
          {fact.derived && <span className="mb-2 block text-brand">Calculated as annual fee × course years.</span>}
          <span className="block space-y-2.5">
            {all.map((f, i) => (
              <span key={i} className={cx("block", i > 0 && "border-t border-stone pt-2.5")}>
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-ink num">{typeof f.value === "number" ? f.value.toLocaleString("en-IN") : String(f.value)}</span>
                  <span className={cx("chip", f.sourceCategory === "official" ? "chip-forest" : "chip-gold")}>{CATEGORY[f.sourceCategory]?.label}</span>
                </span>
                <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="link mt-0.5 inline-flex items-center gap-1">
                  {f.sourceName} <ExternalLink className="h-3 w-3" />
                </a>
                <span className="block text-slate">
                  {f.reportingPeriod ? `Reporting period ${f.reportingPeriod}. ` : ""}Collected {dateShort(f.extractedAt)} by {f.method === "scrapingdog" ? "Scrapingdog extraction" : f.method === "manual-research" ? "manual research" : f.method === "web-research" ? "AI web research" : f.method}. {f.status === "verified" ? "Verified by an admin." : "Not yet verified."}
                </span>
                {f.note && <span className="block text-slate">{f.note}</span>}
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}

export function SourceLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate">
      {(["official", "aggregator", "derived"] as const).map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className={cx("h-1.5 w-1.5 rounded-full", CATEGORY[k].cls)} /> {CATEGORY[k].label}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <AlertTriangle className="h-3 w-3 text-danger" /> Sources disagree
      </span>
    </div>
  );
}
