# Deploying CollegeCompass AI on Firebase

The website goes on **Firebase Hosting** (`https://collegecompassai.web.app`). The API server needs a place to run; pick one:

| | Option A: Hosting + Render | Option B: all on Google (Hosting + Cloud Run) |
|---|---|---|
| Website | Firebase Hosting | Firebase Hosting |
| API | Render (free plan) | Google Cloud Run, same web address as the site (`/api`) |
| Payment card | Not needed | Needed: switch Firebase to the **Blaze** plan (pay as you go; the free allowance covers a hackathon) |
| Private key needed | Yes (pasted into Render) | No (Cloud Run uses the project's own service account) |
| Cold start | Render free plan sleeps after 15 min idle (about 1 minute to wake) | A few seconds |

Commands work the same in PowerShell. Run them from the project folder (`collegecompass-ai`) unless a step says otherwise.

---

## Common steps (both options)

### 1. Firebase console
1. https://console.firebase.google.com → **collegecompassai**.
2. **Authentication** → Sign-in method → enable **Google** and **Email/Password**.
3. **Firestore Database** → Create database → Production mode → **asia-south1 (Mumbai)**.
4. **Project settings** → Service accounts → **Generate new private key** (a JSON file downloads; keep it private). Copy into `server\.env`:
   ```
   FIREBASE_CLIENT_EMAIL=<client_email>
   FIREBASE_PRIVATE_KEY="<private_key, exactly as in the file, with the \n parts>"
   ```
   (Locally this lets you copy data into Firestore. Option B's server doesn't need it.)

### 2. Firebase CLI and security rules
```powershell
npm install -g firebase-tools
firebase login
firebase use collegecompassai
firebase deploy --only firestore:rules
```

### 3. Copy your collected data to Firestore
```powershell
cd server
npm run migrate:firestore -- --dry
npm run migrate:firestore
cd ..
```
Internal logs and caches are skipped so you stay inside Firestore's free daily write limit.

---

## Option A: Firebase Hosting + Render

### A1. Put the code on GitHub (private repository)
```powershell
git init
git add .
git status          # no .env files or Firebase JSON key may be listed
git commit -m "CollegeCompass AI"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/collegecompass-ai.git
git push -u origin main
```

### A2. API on Render
1. https://dashboard.render.com → **New** → **Blueprint** → choose the repository (it reads `render.yaml`).
2. Fill in: `CLIENT_ORIGIN` = `https://collegecompassai.web.app,https://collegecompassai.firebaseapp.com`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (one line with the `\n` parts, no quotes), `ADMIN_EMAILS`, `OPENAI_API_KEY`, `SCRAPINGDOG_API_KEY`.
3. **Apply**. Then open `https://YOUR-APP.onrender.com/api/health`: it should show `"ok":true` and `"database":"firestore"`.

### A3. Website on Firebase Hosting
1. In `client\.env` set the API address:
   ```
   VITE_API_URL=https://YOUR-APP.onrender.com
   ```
2. Build and deploy:
   ```powershell
   npm run deploy:web
   ```
3. Open `https://collegecompassai.web.app`.

---

## Option B: everything on Google (Hosting + Cloud Run)

### B1. Turn on billing
Firebase console → bottom-left **Upgrade** → **Blaze**. Add a card. Optional but wise: Google Cloud console → Billing → **Budgets & alerts** → create a ₹500 budget alert.

### B2. Install the Google Cloud CLI
Download from https://cloud.google.com/sdk/docs/install (Windows installer), then:
```powershell
gcloud auth login
gcloud config set project collegecompassai
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
```

### B3. Deploy the API to Cloud Run
1. Copy `server\cloudrun.env.example.yaml` to `server\cloudrun.env.yaml` and fill in your email, OpenAI key and Scrapingdog key. (This file is git-ignored.)
2. Deploy (Google builds the container from `server\Dockerfile`; the first build takes 3 to 5 minutes):
   ```powershell
   gcloud run deploy collegecompass-api --source server --region asia-south1 --allow-unauthenticated --env-vars-file server/cloudrun.env.yaml --memory 1Gi --no-cpu-throttling --min-instances 0 --max-instances 2
   ```
   If it asks to create an Artifact Registry repository, answer **Y**.
3. It prints a URL like `https://collegecompass-api-xxxxx.a.run.app`. Open `<that URL>/api/health`: it should show `"ok":true` and `"database":"firestore"`.

### B4. Website on Firebase Hosting, with /api pointing at Cloud Run
1. In `client\.env` leave the API address empty (the site and API share one address):
   ```
   VITE_API_URL=
   ```
2. Build and deploy:
   ```powershell
   npm run deploy:web:cloudrun
   ```
3. Open `https://collegecompassai.web.app`, then `https://collegecompassai.web.app/api/health`.

---

## After deploying (both options)

- `collegecompassai.web.app` and `collegecompassai.firebaseapp.com` are already authorized for sign-in. If you add a custom domain, add it in Authentication → Settings → **Authorized domains** and to `CLIENT_ORIGIN`.
- Test: sign in with Google, finish onboarding, open a college (reviews, nearby colleges), ask the chat, run a job search. Your admin email sees **Admin** in the sidebar.
- Updating later:
  - Website: `npm run deploy:web` (Option A) or `npm run deploy:web:cloudrun` (Option B).
  - API: push to GitHub (Option A, Render redeploys) or rerun the `gcloud run deploy` command (Option B).
- Background college research runs whenever the API starts and uses OpenAI credits. Set `ENRICH_COLLEGES` to `false` to stop it.
- After the hackathon, regenerate the OpenAI and Scrapingdog keys you shared in chats.
