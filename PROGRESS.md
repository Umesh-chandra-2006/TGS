# TGS website: progress

What is built, how it was checked, and what is left. Setup and operating steps are in
[HANDOVER.md](HANDOVER.md).

_Last updated: 17 December 2026 (commit after `a4a356d` on `main`)._

## Summary

| Area | Status |
| --- | --- |
| Features F1 to F9 from the HLD | ✅ Built and checked (F9 needs Cloudflare to switch on) |
| UI and UX | ✅ Done: researched design, light and dark themes, mobile first, course artwork |
| Content workflow (single file and bulk import) | ✅ Done |
| CI, previews, deploy, uptime, backups, dependency updates | ✅ Built; Cloudflare steps wait for accounts |
| Real content (notes, alerts, questions after 31 Dec 2026) | ⏳ Waiting for TGS |
| Go-live (domain, Cloudflare, secrets) | ⏳ Waiting for the owner (HANDOVER.md, section 4) |

## Requirements

| ID | Requirement | Status | Notes |
| --- | --- | --- | --- |
| F1 | Course catalogue (course → subject → topic → files) | ✅ | 7 courses, subject and topic pages, a page per file |
| F2 | NCERT Classes 6 to 12 as a course group | ✅ | Class pages and subject pages grouped by band (6–8, 9–10, 11–12) |
| F3 | Library with course, subject and type filters | ✅ | Also language and sort; filters kept in the link |
| F4 | Exam alerts and current affairs, newest first | ✅ | Grouped by month, RSS feed. 8 sample entries |
| F5 | Question of the day | ✅ | Answer, explanation, streak, archive. 31 real questions to 31 Dec 2026 |
| F6 | WhatsApp mentor with course name prefilled | ✅ | Number is a placeholder until `PUBLIC_WHATSAPP_NUMBER` is set |
| F7 | Search over titles, subjects and tags | ✅ | Pagefind in the browser; `/` shortcut |
| F8 | Team content workflow with review | ✅ | `manifest:add`, bulk `import`, validation, PR previews |
| F9 | Cookie-free analytics, views and downloads per file | 🟡 | Code ready; needs the analytics token and the Worker deployed |

| Non-functional target (HLD) | Status | Evidence |
| --- | --- | --- |
| First page under 150 KB of HTML, CSS and JS | ✅ | Home page 87.5 KB raw, 20.9 KB gzip; checked in CI |
| LCP under 2.5 s on 4G | 🟡 | Static, small pages with one preloaded font; to measure on the live site |
| Search visibility | ✅ | Static HTML, sitemap, robots, structured data for courses, files and breadcrumbs |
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
| 17 Dec 2026 | this commit | Handover and progress docs; README, CLAUDE.md and content guide brought up to date |

## How it was checked

Latest run (17 Dec 2026), locally and in GitHub Actions:

- Content check: 7 courses, 129 files (all sizes and checksums verified), 8 alerts, 31 questions.
- Tests: 19 of 19 pass (content rules, cross-checks, bulk importer, CLI dry run).
- Build: 187 pages; Pagefind indexed 170 pages.
- Link check: 9,558 internal links, none broken.
- Page budget: home 87.5 KB raw (limit 150 KB).
- Security audit: no high-severity issues.
- Browser review: light and dark themes, desktop and mobile, home, courses, course and subject
  pages, file page, library, updates, practice, search, about; no console errors.
- Bulk import tried on a messy folder of real PDF and PPTX files (new, replaced, skipped cases),
  then reverted.
- Uptime check script tried against a running and a stopped local server.

Not yet run for real: Cloudflare deploy, R2 upload, the Worker, the off-site backup copy and
the uptime check against a live domain. These need the accounts in HANDOVER.md.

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
| Committed straight to `main` for the dependency and feature merges | Requested by the owner during setup. From now on: branch and pull request (CLAUDE.md) |

## What is left

In order of priority:

1. **Go live** (owner): domain, Cloudflare Pages and R2, GitHub secrets and variables,
   branch protection. HANDOVER.md, section 4.
2. **Real content** (TGS team): import the notes course by course, replace sample alerts,
   schedule daily questions from 1 January 2027, confirm source and licence per file.
3. **Switch on F9** (owner): analytics token and Worker deploy.
4. **Backups** (owner): read-only R2 token and the second bucket.
5. **Before announcing**: privacy page legal review, load test, measure LCP on the live site.

Possible next improvements (not in the HLD): Telugu interface, per-course social share images,
a "recently viewed" list kept on the device, and direct R2 uploads if the library grows past a
few GB.
