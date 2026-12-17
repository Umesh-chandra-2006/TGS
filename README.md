# TGS website

Free, fast, login-free exam notes for **SSC, Sub-Inspector, Police Constable, Railway (RRB),
Intelligence Bureau, Group 2 and NCERT Classes 6 to 12**, from Tirumal Sir General Studies.

Built from the project proposal and HLD: a static site (Astro) with content in Git, files in
Cloudflare R2 behind the CDN, Pagefind search in the browser, and a small optional Worker.

> **Status: build-ready with sample content.** The 129 files in `public/files/`, the alerts and the
> WhatsApp number are placeholders. See "Before launch" below.

## Quick start

```bash
npm ci
npm run dev          # http://localhost:4321
npm run build        # validate + build + search index into dist/
npm run preview      # serve dist/ (search works here)
npm test
```

Bulk import of existing notes: see CONTENT_GUIDE.md, "Import many files at once".

Requires Node 22.23.4 or newer (Astro 7.5 refuses older versions). CI uses the latest Node 22.

## What is where

| Path | What |
| --- | --- |
| `src/content/` | All content: courses, file manifest, alerts, daily questions |
| `src/lib/schema.mjs` | Content schema and cross-checks (used by build, CI and scripts) |
| `src/lib/catalog.ts` | Read-only catalogue API for pages |
| `src/pages/` | Routes: home, courses, subject/class pages, `/notes/<id>/`, library, updates, practice, search, mentor |
| `src/styles/global.css` | Design system tokens and components |
| `public/files/` | Sample files for local dev (not deployed) |
| `worker/` | Optional Cloudflare Worker API |
| `scripts/` | Validator, add-resource CLI, link checker, perf budget, sample generator |
| `.github/workflows/` | CI, PR previews, deploy (+ daily rebuild), weekly checks |
| `CONTENT_GUIDE.md` | How the TGS team adds and replaces files |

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
| F8 | Team content workflow | `npm run manifest:add`, PR + CI validation + preview deploy |
| F9 | Privacy-friendly analytics | Cloudflare Web Analytics (cookie-free) + Worker aggregate counts |

Non-functional: static HTML for every page, sitemap, robots, JSON-LD (Course, LearningResource,
BreadcrumbList, WebSite search), security headers in `public/_headers`, perf budget in CI.

## Deploy setup (one time)

1. Cloudflare: create a Pages project, an R2 bucket with a public custom domain (e.g.
   `files.<domain>`), and (optional) a KV namespace for the Worker.
2. GitHub repository **variables**: `SITE_URL`, `PAGES_PROJECT`, `R2_BUCKET`,
   `PUBLIC_FILES_BASE_URL`, `PUBLIC_WHATSAPP_NUMBER`, `PUBLIC_CONTACT_EMAIL`, optional
   `PUBLIC_API_BASE_URL`, `PUBLIC_CF_ANALYTICS_TOKEN`.
3. GitHub **secrets**: `CLOUDFLARE_API_TOKEN` (Pages edit + R2 write), `CLOUDFLARE_ACCOUNT_ID`.
4. Branch protection on `main`: require the CI check and one review. Two-factor on GitHub and
   Cloudflare for everyone with access.
5. Optional Worker: set the KV id and domain in `worker/wrangler.toml`, then
   `npx wrangler deploy` from `worker/`. Add a Cloudflare rate-limit rule on `/api/hit`.
6. Uptime: add a monitor on `/` and one sample file URL that alerts the owner within 5 minutes.

Until steps 1 to 3 are done, the Deploy and Preview workflows build and check the site, then
skip the Cloudflare step with a warning instead of failing. Dependabot pull requests never get
previews (GitHub withholds secrets from them); CI still checks them.

Rollback: in Cloudflare Pages, promote the previous deployment. R2 bucket versioning should be on.

## Before launch (open questions from the HLD)

- [ ] Named owner and second reviewer
- [ ] Real notes files (replace samples), each with source and licence confirmed
- [ ] Domain name, WhatsApp number and contact e-mail
- [ ] Real alerts and current affairs; daily questions for the coming months
- [ ] Any restricted or paid resources (would need access control)
- [ ] Legal review of the privacy notice under India's DPDP rules
