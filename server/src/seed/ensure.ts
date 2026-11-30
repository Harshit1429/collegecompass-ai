import { Collections, db } from "../db";
import { seedColleges } from "./colleges";
import { seedCourses } from "./courses";
import { seedSkills } from "./skills";
import { seedCareerPaths, seedProjectTemplates } from "./careers";
import { seedDegrees } from "./degrees";

/**
 * Makes sure reference data (catalogue courses, skills, careers, degree programmes, starter colleges)
 * exists. Runs at server start, so a missed or overwritten `npm run seed` can never break pages.
 * Only fills what is missing; never overwrites colleges or user data.
 */
export async function ensureReferenceData() {
  const sets: [string, { id: string }[]][] = [
    [Collections.courses, seedCourses],
    [Collections.skills, seedSkills],
    [Collections.careerPaths, seedCareerPaths],
    [Collections.projectTemplates, seedProjectTemplates],
    [Collections.degrees, seedDegrees],
  ];
  let added = 0;
  for (const [col, rows] of sets) {
    const existing = new Set((await db.list<{ id: string }>(col)).map((r) => r.id));
    for (const r of rows) if (!existing.has(r.id)) {
      await db.set(col, r.id, r);
      added++;
    }
  }
  const colleges = new Set((await db.list<{ id: string }>(Collections.colleges)).map((c) => c.id));
  for (const c of seedColleges) if (!colleges.has(c.id)) {
    await db.set(Collections.colleges, c.id, c);
    added++;
  }
  if (added) console.log(`[seed] added ${added} missing reference records`);
}
