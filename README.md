# CollegeCompass AI

**Your complete student journey, intelligently guided.**

CollegeCompass AI is a full-lifecycle student intelligence platform. It helps a student choose a college before admission, turns their degree into a semester-by-semester skill plan once they're in college, and prepares them for internships, placements and higher education after that. Every college figure shows where it came from.

| Layer | Stack |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, Recharts, Lucide |
| Backend | Node.js, Express 5, TypeScript, Zod, modular services |
| Database | **Cloud Firestore** (via Firebase Admin SDK) |
| Auth | Firebase Authentication (Google + email/password), verified server-side |
| Web data | **Scrapingdog** (Web Scraping API + Google Jobs API) |
| AI | **OpenAI** structured outputs + retrieval-augmented generation |
| Deploy | Vercel (client), Render (API), Firebase (Auth + Firestore) |

---

## Quick start (5 minutes, no keys needed)

```bash
npm install            # root: installs concurrently
npm run install:all    # installs server and client
cp server/.env.example server/.env
```

Edit `server/.env` for local demo mode:

```env
ALLOW_DEMO_AUTH=true
ADMIN_EMAILS=you@example.com
```

```bash
npm run seed           # loads 10 colleges, 27 courses, 50 skills, 9 career paths, 10 project templates, 7 degree programmes
npm run dev            # API on :8080, web on :5173
```

Open http://localhost:5173. Without Firebase credentials the server uses a local JSON store (`server/.data/db.json`) and the client offers a clearly labelled **demo sign-in**. Sign in with the email you put in `ADMIN_EMAILS` to see the admin pages.

> Seed before starting the API in local mode. The running server keeps the local store in memory, so if you re-seed, restart `npm run dev`.

Everything that doesn't need a key works in this mode: the course finder, college discovery, filters, comparison with charts, transparent match scoring, the student journey engine, course recommendations, skill-graph roadmaps, trackers, the financial planner and the admin verification queue. The floating **Ask CollegeCompass** button answers from CollegeCompass data in search mode. AI-only features show a clear "needs a server key" message until you add keys.

## Adding the backend keys at the end (checklist)

The app is built so you can develop everything first and switch services on later. Nothing needs code changes; only `.env` values.

| When you add | What switches on |
|---|---|
| `OPENAI_API_KEY` | AI explanations in course finder and college ranking, admission assistant, mentor advice, AI roadmaps, project plans, interview practice, career guidance, full AI answers in the floating chat and the assistant page, fact extraction from scraped pages |
| `SCRAPINGDOG_API_KEY` | Admin → Scraping (single page and automatic discovery), live internship and job search |
| Firebase server + client values | Real Google and email sign-in, data stored in Firestore instead of the local file |

Order that saves credits: add Scrapingdog first if you like, run **Discover and scrape** (pages are saved), then add OpenAI later and click **Run AI extraction** on each saved page. Extraction never spends Scrapingdog credits.

## Adding the real services

### 1. Firebase (Auth + Firestore)
1. Create a Firebase project. Enable **Authentication → Google** and **Email/Password**.
2. Create a **Firestore** database (production mode). Deploy the deny-all rules: `firebase deploy --only firestore:rules` (all access goes through the API).
3. **Service account** (server): Project settings → Service accounts → Generate new private key. Put `project_id`, `client_email` and `private_key` into `server/.env` (`FIREBASE_PRIVATE_KEY` on one line with `\n`, in double quotes).
4. **Web app** (client): Project settings → Your apps → Web. Copy `apiKey`, `authDomain`, `projectId`, `appId` into `client/.env`.
5. Set `ALLOW_DEMO_AUTH=false`, then `npm run seed` to load reference data into Firestore.

### 2. OpenAI
Set `OPENAI_API_KEY`. Default model is `gpt-4.1-mini` (fast, supports structured outputs); change with `OPENAI_MODEL`. Each user has a daily request limit (`OPENAI_DAILY_REQUEST_LIMIT_PER_USER`), and AI endpoints have a tighter rate limit.

### 3. Scrapingdog (free plan)
Set `SCRAPINGDOG_API_KEY`. The free plan has about **100 credits and concurrency 1**, so the integration is built around that:

| Protection | How |
|---|---|
| Hard credit cap | `SCRAPINGDOG_CREDIT_CAP` (default 90) is checked **before** every call; calls that would exceed it are refused |
| Ledger | Every call is logged in `scrapingJobs` with credits, status and duration; totals in `creditLedger/summary` |
| One request at a time | A serial queue in the client, so concurrency 1 is never exceeded |
| Fetch once | Cleaned page text is stored in `sourceEvidence`; re-running AI extraction costs **0 credits** |
| Cheapest mode first | Static fetch (1 credit) by default; JS rendering (5) only when an admin ticks it |
| Job search cache | Google Jobs results cached 72 h per query (`JOB_SEARCH_CACHE_HOURS`) |
| No wasted retries | 401/403 never retried; 429/5xx retried once; tiny or captcha pages rejected |
| No AI Parser add-on | Extraction uses OpenAI on our cleaned text instead of Scrapingdog's +10-credit parser |

**Suggested budget:** about 30 credits for official pages of 10 colleges (3 pages each), 20 for four job searches, 10 reserved for the live demo, the rest as buffer.

### Scraping official college pages (next phase)

- **Admin → Scraping → Discover official pages automatically:** for each college with an official website, fetches the homepage, ranks its internal links (fee, BCA, placement, admission, eligibility; PDFs and images skipped), fetches the top 1–3 and extracts facts from each. Worst case `1 + pages` credits per college; cached pages are free. Everything lands in the review queue.
- **CLI alternative:** `npm run scrape:colleges --prefix server` (dry run, shows the plan and credits) then add `-- --yes` to fetch. Options `--college=<id>`, `--pages=2`, `--dynamic`. With the local JSON store, stop `npm run dev` before using the CLI.
- Three seeded colleges have no confirmed website; add them in Admin → Colleges first.

## Deployment

- **API on Render:** `render.yaml` is included (root `server/`, build `npm ci --include=dev && npm run build`, start `npm start`, health check `/api/health`). Set the env vars from `server/.env.example`, with `NODE_ENV=production`. The server refuses to start in production without Firebase credentials or with demo auth on.
- **Client on Vercel:** root `client/`, framework Vite, set `VITE_API_URL` to the Render URL plus the `VITE_FIREBASE_*` values. `vercel.json` handles SPA routing.
- Add the Vercel domain to `CLIENT_ORIGIN` on the API and to Firebase Auth → Authorized domains.

## Project structure

```
collegecompass-ai/
├─ server/src
│  ├─ config/env.ts              validated environment
│  ├─ db/                        DataStore interface → Firestore (prod) / local JSON (dev)
│  ├─ middleware/auth.ts         Firebase ID-token verification, roles, dev demo auth
│  ├─ services/
│  │  ├─ facts.ts                provenance resolution + conflict detection
│  │  ├─ scoring.ts              transparent college match scoring (no AI)
│  │  ├─ finance.ts              cost calculations (no AI)
│  │  ├─ journey.ts              prerequisite-aware, year-aware skill planner (no AI)
│  │  ├─ retrieval.ts            BM25-style retrieval for RAG
│  │  ├─ ai/openai.ts            client, grounding rules, usage limits, structured output helper
│  │  ├─ ai/services.ts          CollegeRecommendation, AdmissionAssistant, StudentJourney,
│  │  │                          LearningRoadmap, CareerGuidance, InterviewPreparation,
│  │  │                          ProjectBuilder, Extraction, Assistant
│  │  └─ scrapingdog/            client (cap, ledger, queue), HTML cleaning, pipeline
│  ├─ routes/                    public, recommend, me, trackers, ai, admin
│  └─ seed/                      sourced college data, courses, skills, careers, projects
├─ client/src
│  ├─ components/                design system, provenance marker, stage rail, profile form
│  ├─ layouts/                   public and app shells
│  └─ pages/                     public, colleges, learn, career, app, admin
├─ docs/                         API.md, DATABASE.md, DEMO.md
├─ firestore.rules · firebase.json · render.yaml
```

## Data honesty

- College figures in the seed are **third-party aggregator values** (Shiksha, Collegedunia, Careers360, CollegeDekho, GetMyUni) collected by manual research on 29 Nov 2026, each with its source URL, and marked **unverified**. Where sources disagree, both are kept and the UI flags the conflict.
- Missing values stay missing. Websites we couldn't confirm are left blank for an admin to set.
- Course prices for paid platforms are never hard-coded; the UI links to the live price.
- No salary figures are shown until sourced. No job openings are seeded; they come only from live Google Jobs results.
- Scores (match, coverage, progress) are computed in code with the formula shown in the UI. AI never produces fees, dates, prices or statistics; its outputs are validated against our catalogues (unknown course or skill IDs are dropped).

## What's built vs coming soon

**Working:** course finder (which degree fits you, with fit charts and side-by-side comparison), floating page-aware chat on every page, landing, about, how it works, auth (Firebase or demo), multi-step onboarding, stage-aware dashboard, college discovery and filters, college profiles with provenance, comparison (table, cost, packages, radar, cost ratio), transparent match ranking with AI explanations, admission assistant and per-college trackers, financial planner, student journey, course discovery and comparison, AI and skill-graph roadmaps with progress, project discovery, AI project plans and tracker, Google Jobs opportunities with skill matching, application tracker, placement prep tracker, AI interview practice with feedback, career and higher-education guidance, RAG assistant with sources, reminders from trackers, admin overview, Scrapingdog extraction with human review, source verification, college and user management.

**Labelled coming soon:** scholarship finder, email and push notifications, postgraduate college discovery, course/resource editor, user error reports.

See `docs/DEMO.md` for the two demo journeys and a pre-demo checklist.
