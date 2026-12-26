# TGS website: progress

What is built, how it was checked, and what is left. Setup and operating steps are in
[HANDOVER.md](HANDOVER.md).

_Last updated: 17 December 2026 (`main` at `d1fd570` plus this docs update)._

## Summary

| Area | Status |
| --- | --- |
| Features F1 to F9 from the HLD | ✅ Built and checked (F9 needs Cloudflare to switch on) |
| UI and UX | ✅ Done: researched design, light and dark themes, mobile first, course artwork |
| Content workflow (single file and bulk import) | ✅ Done |
| CI, previews, deploy, uptime, backups, dependency updates | ✅ Built; Cloudflare steps wait for accounts |
| Beyond the HLD: admin panel, SEO and marketing | ✅ Built and tested locally (Worker on Wrangler's local D1); needs Cloudflare and Search Console to go live |
| Real content (notes, alerts, questions after 31 Mar 2027) | ⏳ Waiting for TGS |
| Go-live (domain, Cloudflare, secrets) | ⏳ Waiting for the owner (HANDOVER.md, section 4) |

## Requirements

| ID | Requirement | Status | Notes |
| --- | --- | --- | --- |
| F1 | Course catalogue (course → subject → topic → files) | ✅ | 7 courses, subject and topic pages, a page per file |
| F2 | NCERT Classes 6 to 12 as a course group | ✅ | Class pages and subject pages grouped by band (6–8, 9–10, 11–12) |
| F3 | Library with course, subject and type filters | ✅ | Also language and sort; filters kept in the link |
| F4 | Exam alerts and current affairs, newest first | ✅ | Grouped by month, RSS feed. 8 sample entries |
| F5 | Question of the day | ✅ | Answer, explanation, streak, archive. 121 questions, 1 Dec 2026 to 31 Mar 2027 |
| F6 | WhatsApp mentor with course name prefilled | ✅ | Number is a placeholder until `PUBLIC_WHATSAPP_NUMBER` is set |
| F7 | Search over titles, subjects and tags | ✅ | Pagefind in the browser; `/` shortcut |
| F8 | Team content workflow with review | ✅ | `manifest:add`, bulk `import`, validation, PR previews |
| F9 | Cookie-free analytics, views and downloads per file | 🟡 | Worker + D1 and admin panel built and tested locally; needs the Worker deployed |

Beyond the HLD (requested 17 Dec 2026: "SEO metrics and impressions detection, an admin panel,
marketing"):

| Feature | Status | Notes |
| --- | --- | --- |
| Analytics beacon and collector | ✅ | Page views, visits, daily visitors, sources and UTM campaigns, country, device, language, theme, file opens and downloads, shares, site search terms (personal-looking ones dropped), impressions and clicks of key elements, Core Web Vitals. Per-day totals only |
| Admin panel `/admin/` | ✅ | Overview with tips, Traffic, Content (content gaps from search), SEO, Marketing, Health tabs; date ranges; CSV and JSON export; table view for every chart; demo mode; token login; light, dark and mobile |
| Search Console | 🟡 | Daily sync, clicks and impressions charts, queries, pages, opportunities. Needs the service account |
| On-page SEO audit | ✅ | Runs on every build; errors fail the build; report in the admin panel |
| Verification tags, IndexNow | 🟡 | Built; need the tokens and key |
| Link previews | ✅ | Per-course images (`public/og/`), image size and alt tags |
| Announcements, exam countdowns | ✅ | `promos.json`, `exams.json` (exam dates are samples) |
| Share bars, community links | ✅ | WhatsApp, Telegram, copy link (tagged for attribution) on notes, courses and the daily question; channels appear once set |
| Campaign link builder, QR codes, poster | ✅ | Admin > Marketing |
| Installable offline app | ✅ | Service worker (pages a student opened work offline), install button |

| Non-functional target (HLD) | Status | Evidence |
| --- | --- | --- |
| First page under 150 KB of HTML, CSS and JS | ✅ | Home page 107.6 KB raw, 25.6 KB gzip; checked in CI |
| LCP under 2.5 s on 4G | 🟡 | Static, small pages with one preloaded font; to measure on the live site |
| Search visibility | ✅ | Static HTML, sitemap, robots, structured data, build-time SEO audit (score 96/100, 0 errors), Search Console and IndexNow ready |
| Security and privacy | ✅ | HTTPS headers, CSP, no cookies, no personal data |
| Maintainability: new content needs no code | ✅ | Content-only changes; schema and cross-checks in CI |
| Observability: uptime and error alerts | ✅ | Uptime workflow every 5 min with e-mail and webhook; external monitor recommended |
| Backups to a second location | ✅ | Weekly workflow; off-site copy needs the backup bucket settings |
| Availability, 10x spikes, cost | ⏳ | Depends on Cloudflare (static CDN); load test before launch |

## Work log

| Date | Commit | What |
| --- | --- | --- |
| 17 Dec 2026 | `d0b33dc` | Built the site from the HLD after researching exam and study sites (Testbook, Adda247, Save My Exams, Oak National Academy, NCERT, GOV.UK, physicsandmathstutor). Design direction "calm study desk"; motion and interaction polish per the emil-design-eng skill |
| 17 Dec 2026 | `c629d0c` | Fixed the first deploy failure: empty GitHub variables broke file links. Deploy and preview now skip Cloudflare steps cleanly until configured |
| 17 Dec 2026 | `98036d7`…`f807c3c` | Merged Dependabot updates: Astro 7.5.1, checkout v7, setup-node v7, wrangler-action v4 |
| 17 Dec 2026 | `ce6b2c1` | Node 22.23.4+ required by Astro 7.5 |
| 17 Dec 2026 | `eca0151` | Bulk import of a folder of notes (`npm run import`) with dry-run report |
| 17 Dec 2026 | `a4a356d` | Course line drawings on cards, heroes and the NCERT band; PNG app icons; footer button fix; uptime and backup workflows |
| 17 Dec 2026 | `c455e36` | Handover and progress docs; README, CLAUDE.md and content guide brought up to date |
| 17 Dec 2026 | `d1fd570` | Admin panel, D1 analytics, Search Console sync, SEO audit, IndexNow, link previews, announcements, exam countdowns, share bars, community links, campaign links and QR posters, offline app. Leftover Dependabot branches deleted |
| 17 Dec 2026 | this commit | Docs brought in line with the merge: state of the project, how it works, progress and checks |
| 19 Dec 2026 | branch `design/light-default-photos` | Light theme by default (dark only by choice); new "night desk" dark palette (all text 5.7:1 or better); course photos from Wikimedia Commons on course cards, course heroes and the NCERT band, credited on the About page; larger home headline; SEO audit now accepts a bare `alt` attribute (new test). Build, 38 tests, SEO audit (0 errors), link check and page budget (home 111.1 KB) pass |
| 19 Dec 2026 | `main` | Daily questions for 1 Jan to 31 Mar 2027 (90, all courses, answers balanced across A to D, arithmetic checked by script). `/api/collect` refuses other websites' beacons and is rate limited (300 a minute per hashed address, nothing stored; privacy page updated). Tests for the Worker router: health, collect, counts, admin token, question of the day. Worker checked in the real runtime (Wrangler, local D1). Design branch merged into `main` |
| 19 Dec 2026 | `956621f` | Merged Dependabot PR #5: `actions/upload-artifact` v4 to v7 in the weekly backup workflow (same inputs; CI and Deploy pass) |
| 22 Dec 2026 | branch `about-page` | About page: owner-supplied introduction, vision, mission and Tirumal Sir biography added above the existing site, copyright, photo credit and contact sections. Build, 45 tests, SEO audit (0 errors), link check and page budget pass |
| 26 Dec 2026 | `main` | "About us" link in the header, left of Courses; tighter header between 860 and 1099px so all five links and the mentor button fit |
| 26 Dec 2026 | `main` | Fixed the CI dependency audit: npm `overrides` pin patched `css-select` 7, `css-what` 8.1 and `domutils` 4.1 under Astro's `svgo`. Built site unchanged. Remove the overrides once `svgo` ships with patched versions |

## How it was checked

Latest run (19 Dec 2026, Node 22.24.0, before merging the design, questions and rate-limit work):

- `npm run build` and `npm run check` pass: content check (129 files, 8 alerts, 121 questions,
  1 promo, 4 exams); tests 45 of 45 (adds the Worker router: health, CORS, collect, origin check,
  rate limit, counts, admin token, question of the day); 189 pages, Pagefind 170; SEO audit
  96/100, 0 errors, 11 warnings (long titles); 10,233 internal links, none broken; home page
  111.1 KB raw, 26.5 KB gzip.
- Worker in the real runtime (Wrangler 4, local D1): `wrangler deploy --dry-run` accepts the
  config and the rate-limit binding; page views, events and searches stored as day totals only;
  phone-number search dropped; other-website beacon refused (403); bot beacon not stored; admin
  API 401 without the token and 200 with it; with the limit set to 5, the 6th beacon got 429.
- Screenshots of home, course pages and phones, light and dark.

Previous run (17 Dec 2026, commit `d1fd570`), locally and in GitHub Actions (CI and Deploy passed;
Deploy skips its Cloudflare steps until the account is connected):

- Content check: 7 courses, 129 files (all sizes and checksums verified), 8 alerts, 31 questions,
  1 promo, 4 exams.
- Tests: 37 of 37 pass (adds the analytics collector, admin date ranges, SEO audit rules,
  IndexNow diff, Search Console JWT and sync, promo and exam rules).
- Build: 189 pages; Pagefind indexed 170; SEO audit 0 errors, 11 warnings (long titles).
- Link check: 10,171 internal links, none broken.
- Page budget: home 107.6 KB raw, 25.6 KB gzip (limit 150 KB; was 87.5 KB before the banner, countdown, community card and analytics).
- Worker run locally (Wrangler, local D1): beacons from real browsing stored as totals; bots,
  bad paths and phone-number searches refused; admin API refuses a wrong token; Search Console
  sync skips cleanly without credentials.
- Browser review of the new parts: admin panel live (local Worker) and demo, every tab, light
  and dark, desktop and phone; promo dismiss; countdowns; share bars; community card; service
  worker registration.
- Security audit: no high-severity issues.
- Browser review: light and dark themes, desktop and mobile, home, courses, course and subject
  pages, file page, library, updates, practice, search, about; no console errors.
- Bulk import tried on a messy folder of real PDF and PPTX files (new, replaced, skipped cases),
  then reverted.
- Uptime check script tried against a running and a stopped local server.

Not yet run for real: Cloudflare deploy, R2 upload, the Worker on Cloudflare, Search Console
sync, IndexNow, the off-site backup copy and the uptime check against a live domain. These need the accounts in HANDOVER.md.

## Decisions

| Decision | Why |
| --- | --- |
| Astro static site, content as JSON in Git | No server or database to run; every change is reviewed; near-zero cost (HLD) |
| One route for subject and NCERT class pages | Avoids clashing addresses and keeps links stable |
| Pagefind search with a JSON fallback | Search works offline from a prebuilt index; no search service |
| Files in R2, referenced by storage key | Cheap egress; links never change when a file is replaced |
| Course art as CSS-masked SVG line drawings | Tiny, cached once, takes each course colour in both themes, no stock photo licences |
| Deploy steps skip instead of fail without Cloudflare | Keeps CI green and useful before accounts exist |
| Bulk import is a dry run by default | The team sees every title and problem before anything changes |
| Analytics as per-day totals in D1, no IDs | Answers "what works" without personal data or cookies; D1 upserts are exact and cheap |
| Admin panel as a static page + token-protected API | No server to run; Cloudflare Access recommended as a second lock |
| Charts hand-written in SVG | No chart library in the bundle; follows the dataviz rules (one axis, table view, validated colours) |
| SEO errors fail the build | A missing title or canonical never reaches the live site |
| Committed straight to `main` for the dependency and feature merges | Requested by the owner during setup. The admin, SEO and marketing work was built on a branch and merged into `main` at the owner's request. From now on: branch and pull request (CLAUDE.md) |

## What is left

In order of priority:

1. **Go live** (owner): domain, Cloudflare Pages and R2, GitHub secrets and variables,
   branch protection. HANDOVER.md, section 4.
2. **Real content** (TGS team): import the notes course by course, replace sample alerts,
   schedule daily questions from 1 April 2027, confirm source and licence per file.
3. **Switch on analytics, the admin panel and Search Console** (owner): HANDOVER.md go-live
   steps 11 to 16 (D1, `ADMIN_TOKEN`, Cloudflare Access, service account, IndexNow key,
   community links).
4. **Marketing content** (TGS team): real exam dates in `exams.json`, announcements in
   `promos.json`.
5. **Backups** (owner): read-only R2 token and the second bucket.
6. **Before announcing**: privacy page legal review, load test, measure LCP on the live site.

Possible next improvements: Telugu interface, a "recently viewed" list kept on the device,
shorter titles for the 10 longest note pages (SEO audit warnings), a weekly e-mail summary from
the Worker, and direct R2 uploads if the library grows past a few GB.
