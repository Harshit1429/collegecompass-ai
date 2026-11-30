import { Collections, db } from "../db";
import type { CareerPath, College, LearningResource, Skill } from "../types/domain";
import type { ProjectTemplate } from "../seed/careers";
import type { DegreeProgramme } from "../seed/degrees";

/** Small read-through cache for reference data (changes rarely, read on every recommendation). */
const TTL = 60_000;
const cache = new Map<string, { at: number; rows: unknown[] }>();

async function cached<T>(collection: string): Promise<T[]> {
  const hit = cache.get(collection);
  if (hit && Date.now() - hit.at < TTL) return hit.rows as T[];
  const rows = await db.list<T>(collection);
  cache.set(collection, { at: Date.now(), rows });
  return rows;
}

export const invalidateCatalog = (collection?: string) => (collection ? cache.delete(collection) : cache.clear());

export const catalog = {
  colleges: () => cached<College>(Collections.colleges),
  courses: () => cached<LearningResource>(Collections.courses),
  skills: () => cached<Skill>(Collections.skills),
  careerPaths: () => cached<CareerPath>(Collections.careerPaths),
  projectTemplates: () => cached<ProjectTemplate>(Collections.projectTemplates),
  degrees: () => cached<DegreeProgramme>(Collections.degrees),
};
