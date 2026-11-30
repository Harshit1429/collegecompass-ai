# Demo script

## Before you present (night before)

1. Deploy, or run locally with all keys set. Check `/api/health`: Firestore, Firebase Auth, AI and Scrapingdog should all be true. Open a college page to show student reviews, the online review summary and nearby colleges; try "Near me" on the colleges list.
2. `npm run seed`, then at least the quick wave: `npm run india:bootstrap --prefix server -- --wave=quick --yes` (stop `npm run dev` first in local mode). The landing page's live stats and "explore by state" fill from this.
3. Sign in with your admin email. In **Admin → Scraping**:
   - Set official websites for colleges in **Admin → Colleges** if any are blank.
   - Run extraction on 2–3 official fee or admission pages (1 credit each). Apply the good facts, then verify a few in **Source verification**. This gives you "official source" markers to show.
   - Run 3–4 Google Jobs queries (5 credits each), e.g. `full stack developer intern Jaipur`, `react developer intern remote`, `flutter developer intern`.
4. Create two test accounts to present as: **Priya** (choosing a college) and **Aarav** (second-year BCA). Use incognito windows so you can switch quickly.
5. Keep at least 10 credits for the live extraction moment. The admin overview shows the gauge.

## Demo A: Priya, before admission (about 3 min)

Profile: BCA, ₹3 lakh total budget, Jaipur, 78% in Class 12, placements matter most.

1. **Landing page:** click through the stage rail. "Most sites stop at admission. We cover six stages."
2. **Course finder** (she's unsure between BCA, BSc and BTech): Commerce with Maths, maths comfort 2, "Building apps", "Start working soon". BTech drops to the bottom with "Usually not open to your stream", BCA rises. Switch to **You vs courses** to show the radar, then the side-by-side comparison.
3. **Floating Ask CollegeCompass button:** on a college page, ask "Is this college good for placements?" It knows which college she's viewing.
4. **Find colleges → Find my best matches:** budget 3, 78%, Jaipur, Placements. Rank.
   - Open the breakdown: every criterion shows its formula and data. "Based on 3 of 4 criteria" because we never guess missing data.
   - "Meets published minimum" vs "Minimum % not published": eligibility is checked only against published numbers.
   - AI explanation of trade-offs (it uses only our sourced data).
5. **College profile (JECRC or S.S. Jain):** click a fee marker. Two sources disagree and both are shown with links and dates.
6. **Compare:** four colleges, toggle hostel. Cost chart, package chart (gaps where nothing is published), radar with completeness axis, cost ÷ package ratio.
7. **Live Scrapingdog:** Admin → Scraping → Discover official pages automatically, pick one college, 1 linked page (2 credits). Or paste a known fee page in Extract college data (1 credit). Show the cleaned text, the extracted facts with **evidence quotes** (click Run AI extraction to show Scrapingdog AI reading the same page), apply them. Back on the college page, the new value carries an "official source" marker.
8. **Admission:** start a checklist for the chosen college, add a due date. It appears on the dashboard.
9. **Financial planner:** start from the college; tuition and hostel fill in with their basis. Add a ₹10,000/year scholarship and show the year-by-year chart.

## Demo B: Aarav, second-year BCA (about 3 min). The key demo

Profile: BCA year 2, knows HTML, CSS, JavaScript, basic C++, wants full-stack, ₹500/month, 2 hours a day (14 h/week).

1. **Dashboard:** completely different from Priya's. Stage rail on "Develop", next skills (TypeScript, React, Node.js…), skill progress by category, honest progress copy ("self-reported; not an employability score").
2. **Get advice (AI mentor):** semester focus, a project idea, internship readiness. Courses are validated against our catalogue.
3. **My journey:** semester plan packed at 14 h/week; locked skills show missing prerequisites. Mark React as done and watch the plan reflow.
4. **Courses → For you:** free first; paid options appear because of the ₹500 budget, with the live price on the platform. Compare two courses.
5. **Learning roadmap:** "I want to become a Flutter developer." Stages, assignments, checkpoints; change hours per week and the estimate updates.
6. **Projects:** pick "Notes app with login" or plan a custom idea; save; tick milestones.
7. **Internships & jobs:** cached Google Jobs results with "You have / Learning / To prepare" skills. Track one.
8. **Career & higher ed:** coverage per path; ask "Should I do MCA after BCA?"
9. **Assistant:** "I've completed HTML, CSS and JavaScript. What should I learn next?" The answer cites skills and courses.

Close: "Same platform, two students, two completely different experiences, and every number is traceable."

## If something fails live

- AI down or out of daily budget: scores, journey, skill-graph roadmaps, finance and comparison still work without AI.
- Credits exhausted: everything already fetched is cached; the cap message says so.
- Wi-Fi issues: run the local build and keep screenshots of the AI outputs as backup.
