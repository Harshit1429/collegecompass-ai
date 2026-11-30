# API reference

Base path: `/api`. JSON in, JSON out. Errors use `{ "error": { "code", "message", "details?" } }`.

**Auth:** `Authorization: Bearer <Firebase ID token>`. In local demo mode only (`ALLOW_DEMO_AUTH=true`), `X-Demo-User: demo-xxxx` and `X-Demo-Email` are accepted instead. 🔒 = sign-in required, 🛡 = admin.

**Rate limits:** 120 requests/min per IP overall; 15/min on AI and Scrapingdog endpoints; plus a per-user daily AI request limit and a daily AI credit ceiling.

**Common error codes:** `validation_error` (400), `unauthenticated` (401), `forbidden` (403), `onboarding_required` (409), `not_configured` (503, a key is missing), `credit_cap_reached` (429), `ai_limit` (429), `scrapingdog_quota` (429).

## Public

| Method | Path | Description |
|---|---|---|
| GET | `/health` | Service status (database kind, Firebase, AI provider, Scrapingdog) and credit summary |
| GET | `/colleges/facets` | Programmes with counts; states with cities and counts (public colleges only) |
| GET | `/colleges` | Paginated (`page`, `pageSize` ≤ 100). Filters: `q, course (programme name or "any"), state, city, ownership, type, course, minFee, maxFee, accreditation, hasPlacementData, womenOnly, sort (name, fee-asc, fee-desc, median-desc, accreditation)` |
| GET | `/colleges/:slug` | `?course=` picks the programme. Full record plus resolved facts (`value, primary, alternatives, conflict, basis`) |
| POST | `/colleges/compare` | `{ ids: string[2..4], includeHostel? }` → rows with total cost, cost-to-package ratio, accreditation score |
| POST | `/recommendations/colleges` | `{ course, budgetTotal, class12Percent, preferredCity, includeHostel, weights?, request?, withAI? }` → ranked results with per-criterion scores and explanations; AI narrative when signed in and configured |
| GET | `/courses` | Filters: `q, skill, pricing (free, paid, any), level, platform, certificate` |
| GET | `/skills` · `/career-paths` · `/project-templates` | Reference catalogues |
| GET | `/degrees` | Degree programmes for the course finder, dimension labels, stream labels |
| POST | `/course-finder` | `{ stream, mathComfort 1–5, interests[], goal, prefersThreeYears, avoidCompetitiveEntrance, withAI? }` → your profile vector, ranked programmes with criteria, eligibility, method; AI narrative when signed in and configured |
| POST | `/assistant/quick` | Floating chat. `{ question, page?, history? }`. Works signed out (15 guest AI questions per day per IP). The college being viewed is pinned into retrieval. Without an AI provider returns `mode: "search"` with summaries of matching records |

## Student 🔒

| Method | Path | Description |
|---|---|---|
| GET | `/me` | User (role) and profile |
| PUT | `/me/profile` | Create or replace profile (validated) |
| PATCH | `/me/skills` | `{ id, status: learning, completed, none }` |
| PATCH | `/me/dsa` | `{ topic, status }` placement-prep topic progress |
| GET | `/me/journey` | Deterministic plan: stage, next skills, semester phases, progress, timeline |
| POST | `/me/journey/insight` | AI mentor analysis (course IDs validated against the catalogue) |
| GET | `/me/dashboard` | Stage-aware dashboard payload |
| GET/POST/PATCH/DELETE | `/saved`, `/applications`, `/admission-trackers`, `/projects` | Owner-scoped trackers |
| GET | `/admission-template/:collegeId` | Editable starting checklist (labelled generic) |
| POST | `/projects/plan` | `{ idea, level, templateId? }` → AI project plan |
| GET | `/roadmaps` · PATCH/DELETE `/roadmaps/:id` | Saved roadmaps, progress, notes, weekly hours |
| POST | `/roadmaps/generate` | `{ goal, hoursPerWeek? }` → AI roadmap (or skill-graph roadmap without AI) |
| GET | `/assistant/conversations` · `/assistant/conversations/:id` | Chat history |
| POST | `/assistant/ask` | `{ question, conversationId? }` → RAG answer with cited sources and suggested actions |
| POST | `/admission/ask` | `{ collegeId, question }` → grounded admission guidance |
| GET | `/career/paths` | Career paths with computed skill coverage, missing skills and courses |
| POST | `/career/guidance` | `{ question }` → AI guidance (path IDs validated) |
| POST | `/interview/questions` | `{ role, company?, types[], count }` |
| POST | `/interview/feedback` | `{ question, answer, role }` |
| POST | `/finance/calculate` | Pure calculation: totals, yearly, semester, scholarship-adjusted, by basis |
| GET/PUT | `/finance/plan` | Saved plan |
| GET | `/opportunities` | Cached listings with skill match (`?kind=internship|job`) |
| POST | `/opportunities/search` | `{ query }` → Scrapingdog Google Jobs (5 credits; cached 72 h) |

## Admin 🛡 (`/admin`)

| Method | Path | Description |
|---|---|---|
| GET | `/overview` | Counts, credit summary, recent scraping calls, AI usage and AI credits today |
| POST | `/scrape/college` | `{ collegeId, url, dynamic?, force? }` → fetch (or cache) → clean → AI extraction → pending review |
| GET | `/campaigns/presets` · `/campaigns` | States and cities, programmes; campaign list with progress and logs |
| POST | `/campaigns/estimate` · `/campaigns` | Estimate credits; create (`name, programmes[], locations[{city,state}], searchPages, pagesPerCollege, scrapeColleges, autoApplyOfficial, jobRoles[], creditBudget`) |
| POST | `/campaigns/:id/start` · `/campaigns/:id/pause` | Start or resume; pause |
| POST | `/discover/search` | `{ programme, city, state, page }` one Google search (5 credits); creates hidden colleges for official sites |
| POST | `/reviews/bulk-apply` | `{ officialOnly, collegeId?, campaignId?, limit }` applies facts passing every guard |
| POST | `/colleges/import` | `{ csv, visibility }` columns `name,city,state,website,type,ownership,programmes` |
| GET | `/colleges` (admin) | All colleges incl. hidden, paginated, `visibility` filter |
| POST | `/scrape/discover` | `{ collegeId, maxPages 0–4, dynamic? }` → homepage + top-ranked internal links, each extracted into the review queue; checks worst-case credits first |
| POST | `/reviews/:id/extract` | Run or re-run AI extraction on a saved page (0 Scrapingdog credits) |
| POST | `/scrape/jobs` | `{ query, force? }` |
| GET | `/scrape/jobs-log` | Ledger of Scrapingdog calls |
| GET | `/reviews` · POST `/reviews/:id/apply` `{ factIndexes }` · POST `/reviews/:id/discard` | Human review of extracted facts |
| GET | `/facts?status=unverified|verified|rejected|all` | Every fact with provenance |
| POST | `/facts/decide` | `{ collegeId, path, index, status }` |
| POST | `/colleges` · PATCH `/colleges/:id` | Create college, update identity fields and website |
| GET | `/users` · PATCH `/users/:id` | List users, change role |
