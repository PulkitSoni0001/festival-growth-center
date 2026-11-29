# Festival Growth Center: Challenge A, Attendee Growth, Bengaluru

Pulkit Soni

**Live app:** https://festival-growth-center-ten.vercel.app

A command center for growing the number of people who actually attend a college festival. Slides: `slides/Growth_Strategy.pdf`. Model: `model/model.xlsx` (live formulas) and `model/build_model.py`.

## 1. Answer in brief
- **Target:** 6,016 verified unique visitors (base), 8,693 (stretch), on an assumed ₹12L marketing budget, against 2,050 in the 2025 dataset.
- **Thesis:** buy show-up, not reach. Paid Social + Creators took 55% of 2025 spend and produced 27% of attributed visitors (₹295 each vs ₹87 elsewhere).
- **Bets:** double down on College Block Passes and Squad Unlock Referrals; stage Campus Pop-ups; test the Commitment Engine cheaply; cap Creators Pay-per-Check-in. Reject scaling Paid Social, more nurture email and a celebrity headliner.

## 2. Fact, dataset and assumption
| Tag | Meaning |
|---|---|
| DATASET | computed from the RISA attendee workbook (fictional, synthetic) |
| SOURCED | public source below |
| ASSUMED | our judgement: budget, capacity 10,000/day, β, overlap, confidence, campaign dates, all 2027 results |

Sources: [AISHE 2021-22 college counts, Deccan Herald](https://www.deccanherald.com/india/bangalore-urban-district-tops-list-with-highest-number-of-colleges-1186213.html) (1,106 colleges in Bengaluru Urban); [PheedLoop no-show benchmark](https://pheedloop.com/blog/event-data-lab-report-5) (median about 28% for free events); [Careers360 on Mood Indigo 2025](https://news.careers360.com/iit-bombay-cancels-mood-indigo-pre-registrations-stops-entry-outsiders-crowd-chaos-seedhe-maut-concert-sonu-nigam-vicky-kaushal); [LiveLaw on the Karnataka crowd SOP](https://www.livelaw.in/high-court/karnataka-high-court/karnataka-high-court-crowd-control-bill-chinnaswamy-stadium-stampede-524922) (Feb 2026; latest status not confirmed). Figures were taken from search summaries of these pages; open them before relying on them.

## 3. Data rules (from the dataset's own Read me)
Deduplicate by stable ID (2 marketing, 4 history, 20 check-in repeats). Use the latest status version at or before the as-of date (end of day IST). Only external people count (60 internal/staff/test excluded). A visitor is a distinct external person with an *admitted and verified* check-in. Spend is net of credits. Nothing after the as-of date is visible. Campaign = first touch, observational.

| 2025 funnel | Count |
|---|---|
| Campaign leads (+125 walk-ins) | 3,500 |
| Registered | 2,800 |
| Confirmed, latest status | 2,500 |
| Attended, registered / all visitors | 1,925 / 2,050 |

Traps handled: counting every checked-in person gives 2,150 instead of 2,050; the leads goal is met only if walk-ins count; summed reach is not people; brochure downloaders' higher show-up (82% vs 71%) shrinks to 2–9 points inside five channels and reverses in two; nurture email shows no visible show-up difference (77.2% vs 76.9%).

## 4. Calculations
`visitors = V₂₀₂₅ × (₹new / ₹₂₀₂₅)^β`, β 0.70 base and 0.85 stretch, per channel; minus cross-channel overlap (10% / 5%); plus no-shows recovered (10% / 25%); plus walk-ins at 125/1,925. Pop-ups use ambassador cost per visitor × 2 (base) or × 1.25 (stretch). Capacity = 20,000 person-days ÷ 1.3537 person-days per visitor = 14,774. Sensitivity with base inputs: β 0.6 → 5,212; 0.7 → 6,016; 0.8 → 6,995; 1.0 → 9,644.

**Forecast (app):** current confirmed + last-14-day registration pace × days left (capped by each campaign's budget) × confirm rate, × show-up, + walk-ins. 2027 show-up comes from the matching 2025 channel. The 2025 season, before its event, uses a 72% assumption so it never sees its own outcome. Backtest at 31 Mar 2025: 1,895 (1,675–2,129) vs 1,925 registered visitors. One test only.

**Verdicts:** cost per visitor ÷ target. Scale ≤0.9×, change >1.25×, stop >2×, minimum 30 registrations; all editable.

**Audience sizes (ASSUMED, pools overlap, not summed):** block passes 1,106 colleges × 40 seats; squads 7,400 registrants × 4 invites; ambassadors 150 × 100; pop-ups 40 desk-days × 500; communities 100 × 150; organic 2025 sessions 1,893 × 3.6 budget growth; creators 8 × 10,000; retargeting 9,250 − 7,400 leads. City base about 7.5 lakh students = Karnataka 29.9 lakh ([AISHE 2023-24, Deccan Herald](https://www.deccanherald.com/education/karnataka-continues-to-record-highest-college-density-in-india-past-5-years-aishe-report-4067791), from a search summary, page not opened) × Bengaluru share of colleges 1,106/4,430 (AISHE 2021-22), assuming equal college size and mixing survey years.

## 5. Prioritisation
Score = net base visitors × confidence ÷ ₹ lakh. Block passes 472, squads 439, pop-ups 167, commitment 132, creators 98. Dependencies, overlap and rejects are on slide 2.

## 6. Product
Next.js + Postgres (Supabase, or embedded PGlite locally) + Gemini, deployable on Vercel.
- `lib/metrics.mjs` is the only place metrics are combined; `supabase/metrics.sql` the only place raw rows are counted. Screens, simulator and copilot share them.
- `raw.*` keeps the original dataset untouched; `app.*` is editable; **Data → Reset** restores it.
- **Copilot:** tool-calling. Arithmetic is done in SQL or code. SQL runs as a role that can read only `v.*` views, in a read-only transaction, scoped by season and as-of date. Changes are proposals until a person presses Confirm, and are re-validated and audited on save. Figures in an answer that no query returned are flagged. Every answer shows its queries.
- **One complete workflow** (the brief leaves this blank; this is our reading): Overview bottleneck → Ask analyst → evidence and recommendation → proposed task or budget move → Confirm → board, budget and analytics update → follow-up → a question the data cannot answer.

## 7. Setup
```
npm install
npm run seed      # local PGlite, no accounts needed
npm run dev
```
For the hosted version, put `DATABASE_URL` (Supabase transaction pooler) and `GEMINI_API_KEY` in `.env.local`, run `npm run seed` once, and set the same variables in Vercel. `python scripts/build_seed.py` regenerates seed files from `data/original`.

**Seeding drops and recreates the raw, app, fn and v schemas.** Never run it against a database you need.

## 8. Testing
- `python evals/expected.py && npm test`: 264 checks: 258 comparisons of the SQL layer with independent pandas at six dates, one view check, and 5 attempts to break the read-only role.
- `node evals/smoke.mjs`: 18 checks that edits change analytics, reset restores, guards hold.
- `node evals/copilot.mock.mjs`: 20 checks of the copilot loop, confirm gate, number flagging, decision tools and AI-outage fallback with a scripted model.
- `node evals/copilot.live.mjs <url>`: 30 live questions. First run 18/20, then 26/27, 27/30 and 30/30 after fixes. The set was tuned against, so 30/30 is **not** a clean accuracy estimate. Along the way we found two passing answers that were wrong (a capacity what-if, and a tenfold spend error the grader missed), tightened the graders and fixed the causes.
- `node evals/copilot.fresh.mjs <url>`: 11 fresh questions, including data changed mid-run, hand-graded against pandas. First run: **9 right, 1 partial, 1 wrong** (`evals/fresh-results.json`). All three changed-data questions were right. The two defects were fixed afterwards. This is the fairest accuracy estimate we have, on a small sample.
- Guards added from testing: a self-correction pass when a figure is in no query result; what-ifs answered by the simulator, not the model; campaign IDs supplied live; warnings on empty results.
- `node evals/copilot.decide.mjs <url>`: 12 loosely phrased decision questions, read by hand. A user found that "should I spend 2 lakhs on a creator?" failed with an error. Causes: the number checker did not treat "2 lakhs" as 2,00,000, the step limit threw an error, and there was no tool for spend decisions. Fixes: unit handling, a forced final answer instead of an error, `evaluate_spend` and `plan_cut` calculated in code, and goal checks in code. After that round, none of the 12 errored; one slow reply (46 s) led to time limits on AI calls.
- A final full rerun of the 30-question set was stopped when the free Gemini quota ran out: 16 of the 21 questions reached passed, 4 hit quota or timeout errors, and 1 missed the "simulated" label, now enforced in code. A complete rerun after the last changes has **not** been done.
- If the AI is unavailable, the copilot answers from the same calculations, says so, and does not pretend to have understood the question.
- Tests ran against Supabase with `gemini-flash-lite-latest`; some replies came from fallback models.

## 9. Tools
Claude Code (code, analysis, slides), Next.js, React, pg, PGlite, pandas, openpyxl, headless Chrome for the PDF. No template or external UI kit reused. Hosting plans: Vercel and Supabase free tiers, Gemini free tier.

## 10. Known limitations
- All 2027 performance is simulated; budget, capacity and dates are assumptions. β is not estimated from data.
- First-touch attribution; no incrementality evidence. 2025 is one fictional season.
- No login: anyone with the link can edit. Use Reset. Last write wins.
- Free Gemini quota, measured on this key: 500 requests a day on Flash-Lite and 20 a day on each larger Flash model, counted per model. A question usually takes 2 to 4 requests. The app tries several models, then shows a labelled calculation-only answer. The daily quota resets at midnight Pacific.
- Supabase free projects can pause when idle; a daily health cron reduces that.
