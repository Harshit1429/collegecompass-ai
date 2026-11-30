import { useQuery } from "@tanstack/react-query";
import { get } from "./api";
import type { Course, Journey, Skill } from "./types";

export function useSkills() {
  const q = useQuery({ queryKey: ["skills"], queryFn: () => get<{ results: Skill[] }>("/skills"), staleTime: 5 * 60_000 });
  const byId = new Map((q.data?.results ?? []).map((s) => [s.id, s]));
  return { ...q, skills: q.data?.results ?? [], name: (id: string) => byId.get(id)?.name ?? id, byId };
}

export function useCourses(params: Record<string, string | undefined> = {}) {
  return useQuery({ queryKey: ["courses", params], queryFn: () => get<{ total: number; results: Course[] }>("/courses", params) });
}

export function useJourney(enabled = true) {
  return useQuery({ queryKey: ["journey"], queryFn: () => get<{ journey: Journey }>("/me/journey").then((r) => r.journey), enabled });
}

export const pricingLabel = (c: Course) =>
  ({ free: "Free", "free-audit": "Free to learn", paid: "Paid", subscription: "Subscription" })[c.pricing];

export const certLabel = (c: Course) =>
  ({ free: "Free certificate", paid: "Paid certificate", none: "No certificate", varies: "Certificate varies" })[c.certificate];
