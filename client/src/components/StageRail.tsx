import { cx } from "@/lib/format";

export const STAGES = [
  { id: "discover", title: "Discover", when: "Before admission" },
  { id: "enroll", title: "Enroll", when: "During admission" },
  { id: "develop", title: "Develop", when: "Through your degree" },
  { id: "prepare", title: "Prepare", when: "Before graduation" },
  { id: "graduate", title: "Graduate", when: "First job or PG" },
  { id: "evolve", title: "Evolve", when: "Early career" },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

/** The six-stage journey line. Used as the landing hero device and as the "you are here" marker in the app. */
export function StageRail({ current, onSelect, selected, dark = false, compact = false }: { current?: string; selected?: string; onSelect?: (id: StageId) => void; dark?: boolean; compact?: boolean }) {
  const currentIdx = STAGES.findIndex((s) => s.id === current);
  return (
    <ol className="relative grid grid-cols-6" aria-label="Student journey stages">
      <span aria-hidden className={cx("absolute left-[8.33%] right-[8.33%] top-3 h-0.5 rounded-full", dark ? "bg-white/20" : "bg-stone")} />
      {currentIdx >= 0 && (
        <span
          aria-hidden
          className="absolute left-[8.33%] top-3 h-0.5 rounded-full bg-brand transition-[width] duration-700"
          style={{ width: `${(currentIdx / 5) * 83.33}%` }}
        />
      )}
      {STAGES.map((s, i) => {
        const isCurrent = s.id === current;
        const isPast = currentIdx >= 0 && i < currentIdx;
        const isSelected = selected === s.id;
        const Tag = onSelect ? "button" : "div";
        return (
          <li key={s.id} className="relative flex flex-col items-center text-center">
            <Tag
              {...(onSelect ? { type: "button" as const, onClick: () => onSelect(s.id), "aria-pressed": isSelected } : {})}
              className={cx("group flex flex-col items-center gap-2", onSelect && "cursor-pointer")}
            >
              <span
                className={cx(
                  "relative z-10 flex h-6 w-6 items-center justify-center rounded-full border transition-colors",
                  isCurrent || isSelected ? "border-brand bg-brand" : isPast ? "border-brand bg-brand/30" : dark ? "border-white/40 bg-transparent" : "border-stone bg-white",
                  onSelect && !isSelected && "group-hover:border-brand",
                )}
              >
                {(isCurrent || isSelected) && <span className="h-2 w-2 rounded-full bg-white" />}
              </span>
              <span className={cx("text-[12px] font-semibold sm:text-[13px]", !(isCurrent || isSelected) && "hidden sm:block", dark ? (isSelected || isCurrent ? "text-white" : "text-white/60") : isCurrent || isSelected ? "text-ink" : "text-slate")}>{s.title}</span>
              {!compact && <span className={cx("hidden text-2xs sm:block", dark ? "text-white/45" : "text-slate")}>{s.when}</span>}
            </Tag>
          </li>
        );
      })}
    </ol>
  );
}
