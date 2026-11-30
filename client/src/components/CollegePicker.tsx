import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { get } from "@/lib/api";
import { cx } from "@/lib/format";

export interface PickedCollege { id: string; name: string; city: string; state: string; website?: string }

/**
 * Search-as-you-type college selector. Works with any number of colleges because it asks the API
 * for matches instead of loading every college into a dropdown.
 */
export function CollegePicker({ onPick, placeholder = "Type a college name or city", admin = false, course = "any", exclude = [], className }: {
  onPick: (c: PickedCollege) => void; placeholder?: string; admin?: boolean; course?: string; exclude?: string[]; className?: string;
}) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const h = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const res = useQuery({
    queryKey: ["college-picker", admin, course, debounced],
    queryFn: () =>
      admin
        ? get<{ results: PickedCollege[] }>("/admin/colleges", { q: debounced || undefined, pageSize: 10 })
        : get<{ results: PickedCollege[] }>("/colleges", { q: debounced || undefined, course, pageSize: 10, sort: "name" }),
    enabled: open,
    staleTime: 30_000,
  });
  const rows = (res.data?.results ?? []).filter((r) => !exclude.includes(r.id)).slice(0, 8);
  const pick = (c: PickedCollege) => {
    onPick(c);
    setQ("");
    setOpen(false);
  };
  return (
    <div ref={box} className={cx("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-300" />
      <input
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
          else if (e.key === "Enter" && rows[active]) { e.preventDefault(); pick(rows[active]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        placeholder={placeholder}
        role="combobox"
        aria-expanded={open}
        aria-label={placeholder}
        className="input pl-10"
      />
      {open && (
        <ul role="listbox" className="absolute z-40 mt-1.5 max-h-80 w-full overflow-y-auto rounded-xl border border-stone bg-white p-1 shadow-pop">
          {res.isLoading && <li className="px-3 py-2 text-sm text-slate">Searching…</li>}
          {!res.isLoading && rows.length === 0 && <li className="px-3 py-2 text-sm text-slate">No colleges found</li>}
          {rows.map((c, i) => (
            <li key={c.id} role="option" aria-selected={i === active}>
              <button type="button" onMouseEnter={() => setActive(i)} onClick={() => pick(c)} className={cx("w-full rounded-lg px-3 py-2 text-left", i === active ? "bg-brand-50" : "")}>
                <span className="block text-sm font-semibold text-ink">{c.name}</span>
                <span className="block text-2xs text-slate">{c.city}, {c.state}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
