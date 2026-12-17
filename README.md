# TGS website

Free, fast, login-free exam notes for **SSC, Sub-Inspector, Police Constable, Railway (RRB),
Intelligence Bureau, Group 2 and NCERT Classes 6 to 12**, from Tirumal Sir General Studies.

Built from the project proposal and HLD: a static site (Astro) with content in Git, files in
Cloudflare R2 behind the CDN, Pagefind search in the browser, and a small Worker with D1 for
privacy-safe analytics. Beyond the HLD: a private admin panel (`/admin/`) with traffic, content,
SEO, Search Console and Core Web Vitals reports, plus marketing tools (announcements, exam
countdowns, share buttons, campaign links and QR posters, per-course link previews, IndexNow,
installable offline app).

> **Status: build-ready with sample content, not yet deployed.** The 129 files in `public/files/`,
> the alerts, the exam dates and the WhatsApp number are placeholders. The admin panel, SEO and
> marketing tools are built; they need the Worker and Search Console connected (HANDOVER.md,
> steps 11 to 16). Taking over the project? Start with [HANDOVER.md](HANDOVER.md). What is done
> and what is left: [PROGRESS.md](PROGRESS.md).

## Documentation

| Document | For | What it covers |
| --- | --- | --- |
| [HANDOVER.md](HANDOVER.md) | Owner, next developer | Go-live steps, every setting, daily operations, rollback and restore |
| [PROGRESS.md](PROGRESS.md) | Everyone | What is built, how it was checked, what is left |
| [CONTENT_GUIDE.md](CONTENT_GUIDE.md) | TGS content team | Adding files, bulk import, alerts, daily questions, new courses |
| [CLAUDE.md](CLAUDE.md) | Claude Code and developers | Stack, commands, naming rules, design and motion rules |
| This README | Developers | Quick start, repository map, deploy and backup setup |

## Quick start

```bash
npm ci
npm run dev          # http://localhost:4321
npm run build        # validate + build + search index + SEO audit into dist/
npm run preview      # serve dist/ (search works here)
npm test
npm run check        # after a build: everything CI checks (incl. check:seo)
npm run og-images    # redraw link-preview images after adding a course
```

Bulk import of existing notes: see CONTENT_GUIDE.md, "Import many files at once".

Requires Node 22.23.4 or newer (Astro 7.5 refuses older versions). CI uses the latest Node 22.

## What is where

| Path | What |
| --- | --- |
| `src/content/` | All content: courses, file manifest, alerts, daily questions |
| `src/lib/schema.mjs` | Content schema and cross-checks (used by build, CI and scripts) |
| `src/lib/catalog.ts` | Read-only catalogue API for pages |
| `src/pages/` | Routes: home, courses, subject/class pages, `/notes/<id>/`, library, updates, practice, search, mentor, `/admin/`, `/offline/` |
| `src/pages/admin/`, `src/scripts/admin/` | Private admin panel (hand-written SVG charts, demo mode) |
| `src/scripts/analytics.ts` | Cookie-free analytics beacon (what is and is not sent is listed at the top) |
| `src/content/promos.json`, `exams.json` | Announcement banner and exam countdowns |
| `src/styles/global.css` | Design system tokens and components |
| `public/files/` | Sample files for local dev (deployed only until files come from R2) |
| `public/art/` | Course line drawings (`<course>.svg`), tinted with the course colour via CSS mask |
| `public/icons/`, `public/manifest.webmanifest`, `public/sw.js` | App icons, install manifest, offline service worker |
| `public/og/`, `public/og.png` | Link-preview images (drawn by `npm run og-images`) |
| `public/_headers` | Security headers (CSP, HSTS) and cache rules for Cloudflare Pages |
| `worker/` | Cloudflare Worker: `/api/collect` analytics, admin API, Search Console sync (D1 schema in `schema.sql`) |
| `scripts/` | Validator, add-file CLI, bulk importer, link checker, perf budget, SEO audit, IndexNow ping, link-preview images, sample generator (logic in `lib/`) |
| `tests/` | Node tests: content rules, bulk importer, analytics collector, admin ranges, SEO audit, Search Console sync |
| `.github/workflows/` | CI, PR previews, deploy (+ daily rebuild), uptime, backup, weekly checks |
| `.github/dependabot.yml` | Weekly dependency and GitHub Actions updates |

## Requirements coverage

| ID | Requirement | Where |
| --- | --- | --- |
| F1 | Course catalogue | `/courses/`, `/courses/<course>/`, subject pages |
| F2 | NCERT Classes 6 to 12 | `/courses/ncert/`, `/courses/ncert/class-<n>/`, subject pages grouped by class |
| F3 | Library with filters | `/library/` (course, subject, type, language, sort; shareable URL) |
| F4 | Current affairs and alerts | `/updates/` (+ `/updates/rss.xml`) |
| F5 | Question of the day | Home card, `/practice/` with archive; `/data/questions.json`, Worker `/api/qotd` |
| F6 | WhatsApp mentor | Header, course pages, `/mentor/`: prefilled with course name |
| F7 | Site search | `/search/` (Pagefind), `/` keyboard shortcut |
| F8 | Team content workflow | `npm run manifest:add`, `npm run import`, PR + CI validation + preview deploy |
| F9 | Privacy-friendly analytics | Worker + D1 per-day totals (no IPs, IDs or cookies; honours GPC/DNT), admin panel at `/admin/`; optional Cloudflare Web Analytics |
| Beyond | SEO | Search Console sync, on-page audit at build, Core Web Vitals from real visits, verification tags, IndexNow, per-course link previews |
| Beyond | Marketing | Announcements, exam countdowns, WhatsApp/Telegram share bars, community links, campaign link builder with QR poster, installable offline app |
| Ops | Uptime alerts, backups | `uptime.yml` (every 5 min), `backup.yml` (weekly), `weekly.yml` (dead files, audit) |
| Content | Bulk import of existing notes | `npm run import -- --from <folder>` (CONTENT_GUIDE.md) |

Non-functional: static HTML for every page, sitemap, robots, JSON-LD (Course, LearningResource,
BreadcrumbList, WebSite search), security headers in `public/_headers`, perf budget in CI.

## Deploy setup (one time)

1. Cloudflare: create a Pages project, an R2 bucket with a public custom domain (e.g.
   `files.<domain>`), and a D1 database for the Worker.
2. GitHub repository **variables** (full list with examples in HANDOVER.md): `SITE_URL`, `PAGES_PROJECT`, `R2_BUCKET`,
   `PUBLIC_FILES_BASE_URL`, `PUBLIC_WHATSAPP_NUMBER`, `PUBLIC_CONTACT_EMAIL`,
   `PUBLIC_API_BASE_URL`, and the optional SEO, community and analytics variables.
3. GitHub **secrets**: `CLOUDFLARE_API_TOKEN` (Pages edit + R2 write), `CLOUDFLARE_ACCOUNT_ID`.
4. Branch protection on `main`: require the CI check and one review. Two-factor on GitHub and
   Cloudflare for everyone with access.
5. Worker (analytics and admin panel): HANDOVER.md go-live steps 11 to 14 (D1, `ADMIN_TOKEN`,
   Cloudflare Access on `/admin/*`, Search Console service account, IndexNow).
6. Uptime: the **Uptime** workflow checks the home page, one real file and the API every
   5 minutes once `SITE_URL` is set. A failure emails the repository owner (GitHub >
   Settings > Notifications > Actions). Optional secret `ALERT_WEBHOOK_URL` also posts to a
   Slack or Discord webhook. GitHub may run schedules a few minutes late, so for a guaranteed
   5-minute alert add a free Cloudflare Health Check or UptimeRobot monitor on the same URLs.
7. Backups: see "Backups" below.

Until steps 1 to 3 are done, the Deploy and Preview workflows build and check the site, then
skip the Cloudflare step with a warning instead of failing. Dependabot pull requests never get
previews (GitHub withholds secrets from them); CI still checks them.

Rollback: in Cloudflare Pages, promote the previous deployment.

## Backups

The **Backup** workflow runs every Sunday (and on demand from the Actions tab):

- Always: a full Git bundle of the repository, kept as a workflow artifact for 90 days.
- Once configured: every file in R2 is downloaded, checked against the manifest checksums, and
  copied with the bundle to a second S3-compatible bucket (a different R2 account, Backblaze B2
  or AWS S3). Files deleted from R2 stay in the backup.

Setup: create a read-only R2 API token, then add secrets `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `BACKUP_ACCESS_KEY_ID`, `BACKUP_SECRET_ACCESS_KEY` and variables
`BACKUP_BUCKET`, `BACKUP_S3_ENDPOINT` (plus `BACKUP_REGION` if the provider needs one).

Restore: `git clone tgs-repo-<date>.bundle tgs` for the code and content; for files,
`aws s3 sync s3://<backup-bucket>/files s3://<r2-bucket> --endpoint-url ...` (or upload the
folder in the Cloudflare dashboard).

## Before launch (open questions from the HLD)

- [ ] Named owner and second reviewer
- [ ] Real notes files (replace samples), each with source and licence confirmed
- [ ] Domain name, WhatsApp number and contact e-mail
- [ ] Real alerts and current affairs; daily questions for the coming months
- [ ] Any restricted or paid resources (would need access control)
- [ ] Legal review of the privacy notice under India's DPDP rules
