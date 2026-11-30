import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { Health } from "@/lib/types";
import { cx } from "@/lib/format";

export function Logo({ light = false, to = "/" }: { light?: boolean; to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="CollegeCompass AI home">
      <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden>
        <rect width="32" height="32" rx="9" fill={light ? "#FFFFFF" : "#6555E2"} />
        <circle cx="16" cy="16" r="9.5" fill="none" stroke={light ? "#B7AEF4" : "#B7AEF4"} strokeWidth="1.5" />
        <path d="M16 7.5 19 16 16 24.5 13 16Z" fill={light ? "#6555E2" : "#FFFFFF"} />
        <path d="M16 7.5 19 16H13Z" fill={light ? "#1E1B39" : "#1E1B39"} opacity={0.85} />
      </svg>
      <span className={cx("text-[1.15rem] font-extrabold tracking-tight", light ? "text-white" : "text-ink")}>
        CollegeCompass<span className="ml-1 rounded-md bg-brand-100 px-1.5 py-0.5 text-[0.65rem] font-bold text-brand-700">AI</span>
      </span>
    </Link>
  );
}

export function useHealth() {
  return useQuery({ queryKey: ["health"], queryFn: () => get<Health>("/health"), staleTime: 30_000, retry: 0 });
}

/** Honest integration status: shows which services are live on this deployment. */
export function ServiceStatus({ dark = false }: { dark?: boolean }) {
  const { data, isError } = useHealth();
  const items = data
    ? [
        { label: data.services.database === "firestore" ? "Firestore" : "Local data store", ok: data.services.database === "firestore" },
        { label: data.services.firebaseAuth ? "Firebase Auth" : "Demo sign-in", ok: data.services.firebaseAuth },
        { label: data.services.ai ? "AI on" : "AI not set", ok: data.services.ai },
        { label: data.services.scrapingdog ? `Scrapingdog ${data.credits.used}/${data.credits.cap} credits` : "Scrapingdog not set", ok: data.services.scrapingdog },
      ]
    : [];
  return (
    <div className={cx("space-y-1 text-2xs", dark ? "text-white/60" : "text-slate")}>
      {isError && <p className="text-danger">API unreachable</p>}
      {items.map((i) => (
        <p key={i.label} className="flex items-center gap-2">
          <span className={cx("h-1.5 w-1.5 rounded-full", i.ok ? "bg-success" : "bg-brand")} />
          {i.label}
        </p>
      ))}
    </div>
  );
}
