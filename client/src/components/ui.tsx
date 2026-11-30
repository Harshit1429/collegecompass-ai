import { forwardRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { AlertCircle, Loader2, Lock } from "lucide-react";
import { cx } from "@/lib/format";
import { apiError } from "@/lib/api";

type BtnVariant = "primary" | "accent" | "ghost" | "outline";
// Literal class names so Tailwind keeps them (dynamic `btn-${variant}` strings get purged).
const VARIANT: Record<BtnVariant, string> = { primary: "btn-primary", accent: "btn-accent", ghost: "btn-ghost", outline: "btn-outline" };
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md"; loading?: boolean }>(
  ({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) => (
    <button ref={ref} className={cx(VARIANT[variant], size === "sm" && "btn-sm", className)} disabled={disabled || loading} {...rest}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  ),
);

export function Panel({ children, className, pad = true, as: Tag = "section" }: { children: ReactNode; className?: string; pad?: boolean; as?: "section" | "div" | "article" }) {
  return <Tag className={cx("panel", pad && "panel-pad", className)}>{children}</Tag>;
}

export function PanelTitle({ children, action, sub }: { children: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 className="font-sans text-[15px] font-bold text-ink">{children}</h2>
        {sub && <p className="mt-0.5 text-[13px] text-slate">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, lead, actions }: { title: ReactNode; lead?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b border-stone pb-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-prose">
        <h1 className="text-[2rem] font-bold leading-tight sm:text-[2.35rem]">{title}</h1>
        {lead && <p className="mt-2 text-[15px] text-slate">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} className={cx("input", className)} {...p} />
));
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cx("textarea", className)} {...p} />
));
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...p }, ref) => (
  <select ref={ref} className={cx("input pr-8", className)} {...p}>
    {children}
  </select>
));

export function Field({ label, hint, error, children, htmlFor }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? <p className="mt-1 text-xs text-danger">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} aria-hidden />;
}

export function LoadingRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({ title, body, action, icon }: { title: string; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-stone bg-stone-50/60 px-6 py-8">
      {icon && <div className="text-brand">{icon}</div>}
      <div>
        <p className="font-semibold text-ink">{title}</p>
        {body && <div className="mt-1 max-w-prose text-sm text-slate">{body}</div>}
      </div>
      {action}
    </div>
  );
}

export function ErrorNote({ error, className }: { error: unknown; className?: string }) {
  if (!error) return null;
  const e = apiError(error);
  const notConfigured = e.code === "not_configured";
  return (
    <div role="alert" className={cx("flex gap-3 rounded-md border px-4 py-3 text-sm", notConfigured ? "border-brand-100 bg-warn-50 text-warn" : "border-danger/20 bg-danger-50 text-danger", className)}>
      {notConfigured ? <Lock className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
      <div>
        <p className="font-semibold">{notConfigured ? "This feature needs a server key" : "That didn't work"}</p>
        <p className="mt-0.5">{e.message}</p>
      </div>
    </div>
  );
}

export function Progress({ value, max, label, tone = "forest" }: { value: number; max: number; label?: string; tone?: "forest" | "gold" | "teal" }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  const bar = { forest: "bg-brand", gold: "bg-gradient-to-r from-brand to-lavender", teal: "bg-success" }[tone];
  return (
    <div>
      {label && (
        <div className="mb-1 flex justify-between text-xs text-slate">
          <span>{label}</span>
          <span className="num">
            {value}/{max}
          </span>
        </div>
      )}
      <div className="h-2 w-full overflow-hidden rounded-full bg-brand-50" role="progressbar" aria-valuenow={value} aria-valuemax={max} aria-label={label}>
        <div className={cx("h-full rounded-full transition-[width] duration-500", bar)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div role="tablist" className="inline-flex rounded border border-stone bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("h-8 whitespace-nowrap rounded-sm px-3 text-[13px] font-semibold transition-colors", value === o.value ? "bg-brand text-white" : "text-slate hover:text-ink")}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1.5 num opacity-70">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx("relative h-5 w-9 rounded-full transition-colors", checked ? "bg-brand" : "bg-stone")}
      >
        <span className={cx("absolute left-0 top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-transform", checked ? "translate-x-4" : "translate-x-0.5")} />
      </button>
      {label}
    </label>
  );
}

export function TagInput({ value, onChange, placeholder, suggestions = [] }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: string[] }) {
  const [draft, setDraft] = useState("");
  const add = (t: string) => {
    const v = t.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setDraft("");
  };
  return (
    <div>
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded border border-stone bg-white px-2 py-1.5 focus-within:border-brand">
        {value.map((t) => (
          <span key={t} className="chip-brand">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="ml-0.5 opacity-60 hover:opacity-100">
              ×
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => draft && add(draft)}
          placeholder={value.length ? "" : placeholder}
          className="min-w-[8rem] flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-slate-300"
        />
      </div>
      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {suggestions
            .filter((s) => !value.includes(s))
            .slice(0, 8)
            .map((s) => (
              <button key={s} type="button" onClick={() => add(s)} className="chip-neutral hover:border-slate-300 hover:text-ink">
                + {s}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

export function ComingSoon({ title, body }: { title: string; body: string }) {
  return (
    <div className="panel panel-pad max-w-2xl">
      <span className="chip-gold">Coming soon</span>
      <h2 className="mt-3 text-2xl">{title}</h2>
      <p className="mt-2 text-slate">{body}</p>
    </div>
  );
}
