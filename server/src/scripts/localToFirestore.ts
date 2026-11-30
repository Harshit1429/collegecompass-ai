/**
 * Copies everything from the local development store (server/.data/db.json) into Firestore,
 * so the colleges you scraped locally go live with the deployed app.
 *
 *   npm run migrate:firestore            → copy what the live site needs (existing documents with the same id are overwritten)
 *   npm run migrate:firestore -- --dry   → only count what would be copied
 *   npm run migrate:firestore -- --all   → also copy internal logs and caches (scraping logs, cached page text)
 *
 * Needs FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in server/.env.
 */
import fs from "fs";
import path from "path";
import { getFirestore } from "firebase-admin/firestore";
import { getFirebaseApp } from "../db/firestore";

async function main() {
  const dry = process.argv.includes("--dry");
  const file = path.resolve(process.cwd(), ".data", "db.json");
  if (!fs.existsSync(file)) throw new Error(`No local data found at ${file}. Run this from the server folder of the project that has your scraped data.`);
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, Record<string, Record<string, unknown>>>;
  const app = getFirebaseApp();
  if (!app && !dry) throw new Error("Firestore credentials are missing. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY in server/.env.");
  const fsdb = app ? getFirestore(app) : null;
  fsdb?.settings({ ignoreUndefinedProperties: true });

  // Internal logs and caches the live site doesn't need; skipping them keeps within Firestore's free daily write quota.
  const SKIP = new Set(["scrapingJobs", "sourceEvidence", "searchCache", "aiUsage"]);
  const all = process.argv.includes("--all");
  let total = 0;
  for (const [collection, docs] of Object.entries(data)) {
    if (!all && SKIP.has(collection)) {
      console.log(`${collection}: skipped (internal log/cache)`);
      continue;
    }
    // Firestore documents must stay under 1 MB.
    const entries = Object.entries(docs ?? {}).filter(([id, doc]) => id && !id.includes("/") && JSON.stringify(doc).length < 900_000);
    console.log(`${collection}: ${entries.length} documents`);
    total += entries.length;
    if (dry || !fsdb) continue;
    for (let i = 0; i < entries.length; i += 400) {
      const batch = fsdb.batch();
      for (const [id, doc] of entries.slice(i, i + 400)) {
        const { id: _drop, ...rest } = doc as { id?: string };
        batch.set(fsdb.collection(collection).doc(id), { ...rest, id });
      }
      await batch.commit();
      process.stdout.write(`  copied ${Math.min(i + 400, entries.length)}/${entries.length}\r`);
    }
    process.stdout.write("\n");
  }
  console.log(dry ? `Dry run: ${total} documents would be copied.` : `Done: ${total} documents copied to Firestore.`);
  process.exit(0);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
