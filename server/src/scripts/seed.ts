/**
 * Seeds reference data (colleges, courses, skills, career paths, project templates)
 * into Firestore — or the local JSON store in development.
 *
 *   npm run seed            → upsert reference data (does not touch user data)
 *   npm run seed -- --reset → also overwrites colleges edited via the admin pipeline
 */
import { Collections, db } from "../db";
import { seedColleges } from "../seed/colleges";
import { seedCourses } from "../seed/courses";
import { seedSkills } from "../seed/skills";
import { seedCareerPaths, seedProjectTemplates } from "../seed/careers";
import { LocalStore } from "../db/localStore";
import { seedDegrees } from "../seed/degrees";

async function main() {
  const reset = process.argv.includes("--reset");
  let skipped = 0;
  for (const c of seedColleges) {
    const existing = await db.get(Collections.colleges, c.id);
    if (existing && !reset) {
      skipped++;
      continue;
    }
    await db.set(Collections.colleges, c.id, c);
  }
  for (const c of seedCourses) await db.set(Collections.courses, c.id, c);
  for (const s of seedSkills) await db.set(Collections.skills, s.id, s);
  for (const p of seedCareerPaths) await db.set(Collections.careerPaths, p.id, p);
  for (const t of seedProjectTemplates) await db.set(Collections.projectTemplates, t.id, t);
  for (const d of seedDegrees) await db.set(Collections.degrees, d.id, d);
  if (db instanceof LocalStore) db.flush();
  console.log(
    `Seeded ${seedColleges.length - skipped} colleges (${skipped} existing kept), ${seedCourses.length} courses, ${seedSkills.length} skills, ${seedCareerPaths.length} career paths, ${seedProjectTemplates.length} project templates, ${seedDegrees.length} degree programmes into ${db.kind}.`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
