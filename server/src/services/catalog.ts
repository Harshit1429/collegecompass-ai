import { Collections, db } from "../db";
import type { CareerPath, College, LearningResource, Skill } from "../types/domain";
import type { ProjectTemplate } from "../seed/careers";
import type { DegreeProgramme } from "../seed/degrees";

/**
 * Read-through cache for reference data. With Firestore every full read costs one read per document,
 * so the cache lives longer there and single-college changes are patched in place instead of re-reading.
 */
const TTL = db.kind === "firestore" ? 15 * 60_000 : 120_000;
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

/** Replaces one college in the cached list (or drops it) without re-reading the whole collection. */
export async function patchCachedCollege(id: string) {
  const hit = cache.get(Collections.colleges);
  if (!hit) return;
  const fresh = await db.get<College>(Collections.colleges, id);
  const rows = (hit.rows as College[]).filter((c) => c.id !== id);
  if (fresh) rows.push(fresh);
  hit.rows = rows;
}
