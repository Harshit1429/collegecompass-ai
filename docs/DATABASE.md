# Database (Cloud Firestore)

All access goes through the API using the Firebase Admin SDK; `firestore.rules` denies direct client access. Student-owned documents carry a `uid` field and every tracker route filters and checks ownership on it. Public reference data and student data live in separate collections.

The `DataStore` interface (`server/src/db/store.ts`) runs equality filters in Firestore and sorts in memory, so **no composite indexes are needed** for the MVP. Add indexes when collections grow (for example `applicationTrackers (uid, updatedAt desc)`).

## Provenance model

Every important factual field is a list of `Fact` objects, so conflicting sources stay visible:

```ts
Fact<T> {
  value: T
  sourceUrl: string
  sourceName: string            // e.g. "Shiksha", "MUJ official website"
  sourceCategory: "official" | "aggregator" | "user" | "derived"
  reportingPeriod?: string      // e.g. "2024-25"
  extractedAt: string           // ISO timestamp
  method: "manual-research" | "scrapingdog" | "admin"
  status: "unverified" | "verified" | "rejected"
  note?: string                 // scope notes, evidence quote from the page
}
```

`services/facts.ts` resolves the displayed value (verified official > official > verified aggregator > latest aggregator) and flags numeric disagreements above 10%.

## Collections

| Collection | Key | Contents |
|---|---|---|
| `users` | Firebase uid | email, role (`student`/`admin`), demo flag, timestamps |
| `studentProfiles` | uid | status (pre-admission, in-college, graduate), academic, preferences, financial, career, availability, skills[], dsaProgress, financePlan |
| `colleges` | slug | identity, `visibility` (public/hidden), `websiteHost` (de-duplication), `discovery` (query, campaign), `scrapedAt`, courses[] (fees, eligibility, seats, admission mode as FactLists), hostelAnnual, placements (scope + FactLists), accreditation, recruiters, dataStatus, lastVerifiedAt |
| `courses` | id | learning resources: platform, provider, url, skills[], level, pricing, priceNote, certificate, verification |
| `skillCatalog` | id | name, category, tracks[], prerequisites[], recommendedYear, estimatedHours |
| `degreeProgrammes` | id | UG programmes for the course finder: eligibility by stream, admission routes, editorial focus ratings (1–5), roles, higher studies |
| `careerPaths` | id | required skills, entry roles, certifications (official links), further education |
| `projectTemplates` | id | track, level, features, stack, skills |
| `learningRoadmaps` | auto | uid, goal, stages[] (items with done flags, courseIds), hoursPerWeek, notes, generatedBy |
| `projects` | auto | uid, title, status, milestones[], repoUrl, AI plan |
| `applicationTrackers` | auto | uid, title, company, stage, dates, notes |
| `admissionTrackers` | auto | uid, collegeId, steps[] (done, dueDate), templateNotice |
| `savedItems` | auto | uid, type, refId |
| `chatConversations` | auto | uid, title, messages[] (with cited sources) |
| `opportunities` | hash(title, company, location) | Google Jobs listing, detected skills, source + fetchedAt |
| `searchCache` | hash(query) | query, fetchedAt, opportunity ids |
| `sourceEvidence` | hash(url) | cleaned page text, tables, relevant links, fetchedAt, method |
| `extractionReviews` | auto | collegeId, url, sourceCategory, AI result with evidence quotes, status |
| `scrapingCampaigns` | auto | India-wide campaign config, cursor (phase + index), stats, credit spend, activity log |
| `scrapingJobs` | auto | every Scrapingdog call: endpoint, target, credits, status, duration |
| `creditLedger` | `summary` | credits used, call count, last call |
| `aiUsage` | `uid_YYYY-MM-DD` | requests, tokens, by feature |

## Mapping to the original 28-collection plan

Universities, FeeStructures and PlacementReports are embedded in `colleges` as FactLists (they're always read together); AdmissionProcesses are per-student editable `admissionTrackers`; StudentSkills live in the profile; Internships and Jobs share `opportunities` (`kind`); Certifications are on `careerPaths`; Notifications are derived from tracker due dates; UserGoals are roadmaps.
