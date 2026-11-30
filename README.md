# CollegeCompass AI

**Your complete student journey, intelligently guided.**

CollegeCompass AI is a full-lifecycle student intelligence platform. It helps a student choose a college before admission, turns their degree into a semester-by-semester skill plan once they're in college, and prepares them for internships, placements and higher education after that. Every college figure shows where it came from.

| Layer | Stack |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS (purple theme, Plus Jakarta Sans via Google Fonts), React Router, TanStack Query, React Hook Form + Zod, Recharts, Lucide |
| Backend | Node.js, Express 5, TypeScript, Zod, modular services |
| Database | **Cloud Firestore** (via Firebase Admin SDK) |
| Auth | Firebase Authentication (Google + email/password), verified server-side |
| Web data | **Scrapingdog** (Web Scraping API + Google Jobs API) |
| AI | **OpenAI**: structured outputs validated with zod, Responses API web search for college research, reviews, jobs and courses; retrieval-augmented answers |
| Deploy | Vercel (client), Render (API), Firebase (Auth + Firestore) |

---

## Quick start

`server/.env` is already filled in for you (Firebase project ID and your Scrapingdog key). **Never commit it or share it**: it's in `.gitignore`.

```bash
npm install            # root: installs concurrently
npm run install:all    # installs server and client
```

Open `server/.env` and set `ADMIN_EMAILS` to the email you sign in with (comma-separate several). Then:

```bash
npm run seed           # reference data: courses, skills, careers, programmes, scholarships, 10 starter colleges
npm run dev            # API on :8080, web on :5173
```

Open http://localhost:5173 and sign in with Google or email (enable both in Firebase console → Authentication → Sign-in method first). Data lives in `server/.data/db.json` until you add the Firestore service account.

Want to try it without Firebase sign-in? Set `ALLOW_DEMO_AUTH=true` in `server/.env` for a labelled demo sign-in (local only; production refuses to start with it).

## Fill colleges across India (one command, on your machine)

`india:bootstrap` uses Google Search through Scrapingdog to find **official** college websites city by city (aggregator portals are excluded), fetches each college's homepage plus its best fee, admission and placement pages, and extracts fees, Class 12 cut-offs, packages, NAAC grade and year founded, each with the exact line it came from. Pages are read with a free rule-based reader by default, so the waves cost only fetch and search credits. Set `AI_EXTRACT_PAGES=true` to also read every page with Scrapingdog AI (+10 credits per page), or run AI on single pages later from Admin → Source verification. Colleges with an institution-like homepage are published automatically and marked *unverified* until you check them in Admin → Source verification.

Stop `npm run dev` first (the local store must not be open twice), then run the waves in order:

```bash
cd server
npm run india:bootstrap -- --wave=quick --yes   # ~600 credits: BCA + BTech CSE in the 8 metros (about 15 min)
npm run india:bootstrap -- --wave=1 --yes       # ~2,500: state capitals
npm run india:bootstrap -- --wave=2 --yes       # ~12,000: BCA, BTech CSE, BBA, BCom in all ~120 cities
npm run india:bootstrap -- --wave=3 --yes       # ~12,000: MCA, MBA, BSc CS in all cities
cd .. && npm run dev
```

Facts are read with the free rule-based reader plus AI (when `OPENAI_API_KEY` is set). Leave out `--yes` to see the plan and credit estimate without spending anything. Press **Ctrl+C** to pause; running the same wave again resumes where it stopped. The global cap `SCRAPINGDOG_CREDIT_CAP=48000` is checked before every request, so the four waves (~27,000) leave about 21,000 credits for job searches and re-runs. On Windows PowerShell the commands are the same.

You can run the same campaigns from the browser in **Admin → India campaigns** (pick states and programmes, see a live estimate, start and pause).

## Adding the backend keys at the end (checklist)

The app is built so you can develop everything first and switch services on later. Nothing needs code changes; only `.env` values.

| When you add | What switches on |
|---|---|
| `OPENAI_API_KEY` | All AI: explanations in course finder and college ranking, admission assistant, mentor advice, AI roadmaps, project plans, interview practice, career guidance, AI answers in the floating chat and the assistant page, college web research that fills missing data, online review summaries, web courses, job-search fallback |
| `YOUTUBE_API_KEY` | Free YouTube video courses with length and views on the Courses page |
| `SCRAPINGDOG_API_KEY` | Admin → Scraping (single page and automatic discovery), live internship and job search |
| Firebase server + client values | Real Google and email sign-in, data stored in Firestore instead of the local file |

Saved pages are never fetched twice: **Run AI extraction** on a saved page reuses the saved text.

## Adding the real services

### 1. Firebase (Auth + Firestore)

Your project **collegecompassai** is already wired in: `client/.env` holds its web config (public identifiers, safe to ship) and `server/.env.example` sets `FIREBASE_PROJECT_ID=collegecompassai`. With just the project ID, the server can verify sign-ins, so Google and email sign-in work right away while data stays in the local store. Add the service account later to move data to Firestore.

Remaining console steps:
1. In the Firebase console, enable **Authentication → Sign-in method → Google** and **Email/Password**. `localhost` is an authorised domain by default; add your Vercel domain when you deploy.
2. Create a **Firestore** database (production mode). Deploy the deny-all rules: `firebase deploy --only firestore:rules` (all access goes through the API).
3. **Service account** (server, when you're ready for Firestore): Project settings → Service accounts → Generate new private key. Put `project_id`, `client_email` and `private_key` into `server/.env` (`FIREBASE_PRIVATE_KEY` on one line with `\n`, in double quotes).
4. Set `ALLOW_DEMO_AUTH=false`, then `npm run seed` to load reference data into Firestore.

### 2. AI (OpenAI)

Create a key at https://platform.openai.com/api-keys (the account needs billing or credits) and set `OPENAI_API_KEY` in `server/.env`. That switches on:

- every AI feature: floating chat, assistant, course finder and college ranking explanations, admission assistant, learning roadmap, project plans, interview practice, career guidance, dashboard advice. Answers use OpenAI structured outputs, so they always match the expected format.
- **college research**: for colleges missing fees, Class 12 cut-offs, hostel fees, placements, NAAC grade or founding year, the Responses API `web_search` tool looks them up and fills only the missing fields. Each value keeps the page it came from and is marked "AI web research, unverified". It runs in the background after start-up and immediately when someone opens a college that's missing data. Existing data is never overwritten, and records that turn out not to be colleges are hidden.
- **online review summaries** on each college page (what students say on Shiksha, Careers360, Collegedunia, Google and others, with star ratings and links to the pages read).
- **job search fallback** (real listings with links if Google Jobs via Scrapingdog fails) and **web courses** (paid and free certificate courses with course links).

`OPENAI_MODEL` defaults to `gpt-5-mini`; if your key can't use it, the server falls back to `gpt-4.1-mini`, then `gpt-4o-mini`. Each student has a daily AI limit (`AI_DAILY_REQUEST_LIMIT_PER_USER`). Gemini still works as an alternative: `AI_PROVIDER=gemini` plus `GEMINI_API_KEY`.

### 3. YouTube courses

Free video courses on the Courses page come from **Scrapingdog's YouTube Search API** with your existing Scrapingdog key (5 credits per topic, cached for a week), filtered to full courses of 45 minutes or more and sorted by views, in Hindi when that's the student's preferred language. If you'd rather use Google's own API, set `YOUTUBE_API_KEY` (YouTube Data API v3) and it takes priority.

### 4. Scrapingdog

Set `SCRAPINGDOG_API_KEY`, then size the limits to your plan. For your 50,000 credits, set `SCRAPINGDOG_CREDIT_CAP=48000` (keeps a buffer) and `SCRAPINGDOG_CONCURRENCY` to the parallel-request limit shown in your Scrapingdog dashboard (1 if unsure). The same protections apply at any size:

| Protection | How |
|---|---|
| Hard credit cap | `SCRAPINGDOG_CREDIT_CAP` (default 90) is checked **before** every call; calls that would exceed it are refused |
| Ledger | Every call is logged in `scrapingJobs` with credits, status and duration; totals in `creditLedger/summary` |
| Plan-sized concurrency | A limiter allows at most `SCRAPINGDOG_CONCURRENCY` requests at once; credits for in-flight requests are reserved so parallel calls can't overshoot the cap |
| Fetch once | Cleaned page text is stored in `sourceEvidence`; re-running AI extraction costs **0 credits** |
| Cheapest mode first | Static fetch (1 credit) by default; JS rendering (5) only when an admin ticks it |
| Job search cache | Google Jobs results cached 72 h per query (`JOB_SEARCH_CACHE_HOURS`) |
| No wasted retries | 401/403 never retried; 429/5xx retried once; tiny or captcha pages rejected |
| Fetch once, read many | Pages are cleaned and cached; rule extraction is free and AI extraction reuses the cached text (no second fetch) |

## India-wide data (Admin → India campaigns)

A campaign covers programmes × cities across India in three resumable phases:

1. **Search** (5 credits per query): Google Search through Scrapingdog finds official college websites for e.g. "BCA colleges in Pune, Maharashtra". Aggregator portals (Shiksha, Collegedunia, Careers360 and others) are excluded from the query and filtered from results; we never scrape them. New colleges are created **hidden**.
2. **Scrape** (1 credit per page): each new college's homepage plus its best fee, admission and placement pages, fetched once and cached.
3. **Jobs** (5 credits per query, optional): Google Jobs per role and city.

Facts are extracted per programme (rule-based reader, or Scrapingdog AI with `AI_EXTRACT_PAGES=true`) (BCA, BTech CSE, BSc CS, BSc Data Science, BBA, BCom, BA Economics, MCA, MBA), each with a verbatim quote. Guards drop implausible values (for example a "fee" of ₹85), unrecognised programmes and duplicates. With **auto-apply** on, facts from official pages go live as *unverified* and the college becomes visible. Progress is saved after every step; a server restart pauses running campaigns rather than spending credits unattended. Each campaign has its own credit budget on top of the global cap.

**Planning your 50,000 credits**: see the wave table in "Fill colleges across India" above; the campaign form in the admin also shows a live estimate.

Run wave 1, check results in Admin → Colleges and Source verification, then scale. You can also import official lists (AISHE, UGC or state exports) as CSV in Admin → Colleges, then run "Discover official pages automatically" on them.

Students filter colleges by **programme, state and city**; filter options come from the data actually collected. College pages switch between programmes, and the course finder links to live college counts.

### Scraping official college pages (next phase)

- **Admin → Scraping → Discover official pages automatically:** for each college with an official website, fetches the homepage, ranks its internal links (fee, BCA, placement, admission, eligibility; PDFs and images skipped), fetches the top 1–3 and extracts facts from each. Worst case `1 + pages` credits per college; cached pages are free. Everything lands in the review queue.
- **CLI alternative:** `npm run scrape:colleges --prefix server` (dry run, shows the plan and credits) then add `-- --yes` to fetch. Options `--college=<id>`, `--pages=2`, `--dynamic`. With the local JSON store, stop `npm run dev` before using the CLI.
- Three seeded colleges have no confirmed website; add them in Admin → Colleges first.

## Deployment

Step-by-step guide: **[docs/DEPLOY.md](docs/DEPLOY.md)**. The website deploys to **Firebase Hosting** (`npm run deploy:web`); the API runs on Render (no card needed) or on Google Cloud Run behind the same Firebase address (`npm run deploy:web:cloudrun`). Local data moves to Firestore with `npm run migrate:firestore`.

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
│  │  ├─ ai/llm.ts               OpenAI structured outputs, grounding rules, usage limits, model fallback
│  │  ├─ ai/webSearch.ts         OpenAI Responses web_search (or Gemini grounding) with sources
│  │  ├─ ai/geminiAi.ts          optional Gemini provider
│  ├─ routes/reviews.ts          student reviews, online review summary, nearby colleges
│  │  ├─ ai/scrapingdogAi.ts     JSON extraction/repair helpers (+ optional Scrapingdog ChatGPT provider)
│  ├─ services/enrich.ts         college web research (fills missing facts with sources)
│  ├─ services/jobs.ts           background job search, AI web search fallback
│  ├─ services/learning.ts       YouTube courses (Scrapingdog YouTube Search) + web course discovery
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

**Working:** course finder (which degree fits you, with fit charts and side-by-side comparison), floating page-aware chat on every page, landing, about, how it works, auth (Firebase or demo), multi-step onboarding, stage-aware dashboard, college discovery and filters, college profiles with provenance, comparison (table, cost, packages, radar, cost ratio), transparent match ranking with AI explanations, admission assistant and per-college trackers, financial planner, student journey, course discovery and comparison, AI and skill-graph roadmaps with progress, project discovery, AI project plans and tracker, Google Jobs opportunities with skill matching, application tracker, placement prep tracker, AI interview practice with feedback, career and higher-education guidance, RAG assistant with sources, reminders from trackers, admin overview, Scrapingdog extraction with human review, source verification, college and user management, India-wide discovery campaigns and the `india:bootstrap` CLI, OpenAI everywhere, AI web research that fills missing college data with sources, student reviews with an online review summary, nearby colleges and "near me" search, live YouTube and certificate courses per skill, background job search with live status, national scholarships (PM-USP CSSS, AICTE Pragati, AICTE Saksham) with an eligibility check and official links.

**Labelled coming soon:** state scholarship catalogue, email and push notifications, postgraduate college discovery, course/resource editor, user error reports.

See `docs/DEMO.md` for the two demo journeys and a pre-demo checklist.
