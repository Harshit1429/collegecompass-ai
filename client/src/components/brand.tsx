import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { Health } from "@/lib/types";
import { cx } from "@/lib/format";

export function Logo({ light = false, to = "/" }: { light?: boolean; to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="CollegeCompass AI home">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <rect width="32" height="32" rx="7" fill={light ? "#F6F3EC" : "#172B3A"} />
        <circle cx="16" cy="16" r="10" fill="none" stroke="#B49A65" strokeWidth="1.5" />
        <path d="M16 7.5 19 16 16 24.5 13 16Z" fill={light ? "#172B3A" : "#F6F3EC"} />
        <path d="M16 7.5 19 16H13Z" fill="#B49A65" />
      </svg>
      <span className={cx("font-serif text-[1.2rem] font-medium tracking-tight", light ? "text-ivory" : "text-navy")}>
        CollegeCompass<span className="ml-1 font-sans text-[0.7rem] font-bold text-gold">AI</span>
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
        { label: data.services.openai ? `OpenAI` : "OpenAI not set", ok: data.services.openai },
        { label: data.services.scrapingdog ? `Scrapingdog ${data.credits.used}/${data.credits.cap} credits` : "Scrapingdog not set", ok: data.services.scrapingdog },
      ]
    : [];
  return (
    <div className={cx("space-y-1 text-2xs", dark ? "text-ivory/60" : "text-slate")}>
      {isError && <p className="text-rust">API unreachable</p>}
      {items.map((i) => (
        <p key={i.label} className="flex items-center gap-2">
          <span className={cx("h-1.5 w-1.5 rounded-full", i.ok ? "bg-[#7FB59B]" : "bg-gold")} />
          {i.label}
        </p>
      ))}
    </div>
  );
}
