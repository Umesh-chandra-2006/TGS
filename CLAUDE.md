# TGS website: working agreement for Claude Code

TGS (Tirumal Sir General Studies) is a free, login-free library of exam notes (PDF and PPT) for
SSC, Sub-Inspector, Police Constable, Railway (RRB), Intelligence Bureau, Group 2 and NCERT
Classes 6 to 12. The site is a **content catalogue, not an application**: every page is generated
at build time from files in `src/content/`. There is no database and no server to run.

## Stack

- **Astro 7, static output** (`astro.config.mjs`). Zero JS by default; small inline scripts only.
- **Content**: JSON in `src/content/`, validated by zod schemas in `src/lib/schema.mjs` (plain JS so
  Node scripts can import it; types in `schema.d.mts`). `src/lib/catalog.ts` is the only module pages
  read content from.
- **Files**: binaries live in Cloudflare R2, referenced by `storageKey`. `public/files/` holds
  *sample* placeholder files for local dev only; it is deleted from `dist` before deploy.
- **Search**: Pagefind, built after `astro build`; fallback index at `/data/resources.json`.
- **API**: Cloudflare Worker in `worker/` with D1 (`schema.sql`): `/api/collect` (analytics
  beacon), `/api/counts`, `/api/qotd`, `/api/admin/*` (Bearer `ADMIN_TOKEN`), daily cron for the
  Search Console sync. Logic in plain JS (`collect.js`, `admin.js`, `gsc.js`) so tests run in Node.
- **Admin panel**: `/admin/` (`src/pages/admin/`, `src/scripts/admin/`): static page, data from
  the Worker; demo data when no API is set. Never linked, indexed or put in the sitemap.
- **SEO**: every build runs `scripts/seo-audit.mjs` (errors fail the build, report at
  `/admin/seo-audit.json`); IndexNow ping after deploy; link previews in `public/og/`.
- **Hosting**: Cloudflare Pages. CI/deploy in `.github/workflows/`: `ci`, `preview`, `deploy`
  (+ daily rebuild), `uptime` (every 5 min), `backup` (weekly), `weekly` (audit, dead files).
  Each skips its Cloudflare steps with a warning until the secrets exist; keep it that way.
- **Node**: 22.23.4 or newer (Astro 7.5 refuses older).

## Commands

| Task | Command |
| --- | --- |
| Dev server | `npm run dev` (port 4321) |
| Validate content | `npm run validate` (add `-- --files` to require every file locally) |
| Tests | `npm test` |
| Full build (validate, Astro, Pagefind, SEO audit) | `npm run build` |
| SEO audit only (after build) | `npm run check:seo` |
| Redraw link-preview images (new course) | `npm run og-images` |
| Link check / perf budget (after build) | `npm run check:links` / `npm run check:budget` |
| Everything CI runs | `npm run check` (after `npm run build`) |
| Add a notes file | `npm run manifest:add -- --file <path> --course <slug> --subject <slug> [--topic <slug>] [--class N] --title "..."` |
| Bulk import a folder of notes | `npm run import -- --from <folder>` (dry run; add `--write`, `--dev`, `--add-topics`) |
| Serve a finished build without Node | `python -m http.server 4323 --directory dist` (launch config `tgs-static`) |
| Regenerate sample files | `npm run sample-files` (needs `pip install reportlab python-pptx`) |

Builds take about 2 minutes on Windows; run long commands in the background.

## Content model (see `src/lib/schema.mjs`)

- `courses/<slug>.json`: course → `subjects[]` → `topics[]`. File name must equal the slug.
  NCERT is one course with `group: "ncert"`; its subjects list the `classes` they are taught in.
- `resources.json`: one entry per file: `id`, `course`, `subject`, optional `topic`, `classLevel`
  (NCERT only, required there), `type` (`pdf`|`ppt`), `sizeBytes`, `storageKey`, `checksum`
  (`sha256:<hex>`), `updated`, `language`, `source`, `licence`.
- `alerts.json`: dated `exam-alert` / `current-affairs` entries. `questions.json`: one MCQ per date.
- `promos.json`: dated announcement banners. `exams.json`: exam dates for countdowns.

## Naming rules

- Slugs and ids: lowercase, digits, single hyphens (`time-and-work`).
- Storage keys: `<course>/<subject>/<topic>-<kind>.pdf`, NCERT: `ncert/class-<n>/<subject>-<kind>.pdf`.
- Resource ids: `<course>-<subject>-<topic>-<kind>` (`ncert-<n>-<subject>-<kind>`).
- **Never rename a published `id` or `storageKey`**: they are public URLs that students share.

## Never change without the owner's explicit approval

- Hosting and deploy config: `.github/workflows/*`, `worker/wrangler.toml`, `public/_headers`.
- Public URLs: route structure under `src/pages/`, existing resource ids and storage keys.
- Analytics and privacy behaviour: `src/scripts/analytics.ts`, `worker/src/collect.js`, the
  privacy page. The site must never set cookies or collect personal data: the Worker stores
  per-day totals only (no IP, user agent, ID or fingerprint), drops personal-looking search
  terms, and nothing is sent under GPC/DNT. Any new signal must be listed on the privacy page.
- The admin panel's access model (`ADMIN_TOKEN`, Cloudflare Access) and `/admin/` staying
  noindex, out of the sitemap and out of robots.
- The content schema's required fields.

## Design system (`src/styles/global.css`)

"Calm study desk": warm paper background, deep indigo brand, one saffron highlight, a per-course
accent (`accent-<name>` classes set `--a` / `--a-soft`). Mobile first, 44px tap targets, bottom tab
bar under 860px. Light and dark themes via `data-theme` on `<html>`: **light is the default**;
dark only when the student picks it (saved as `tgs-theme`). Dark is "night desk": ink-blue paper,
warm off-white text, saffron as the primary action colour.

Motion follows the `emil-design-eng` skill (`.agents/skills/emil-design-eng/SKILL.md`):
- Use the tokens `--ease-out`, `--ease-in-out`, `--t-press`, `--t-hover`, `--t-enter`; never
  `transition: all`, never `ease-in`, UI animations under 300ms.
- Every pressable element scales on `:active` (`scale(var(--press))`, 0.97; large cards 0.985).
- Hover effects live inside `@media (hover: hover) and (pointer: fine)`.
- Entrances use `@starting-style` (the `.enter` utility) and only for content a user action
  reveals. No animation for keyboard-driven or per-keystroke changes (search, filters, "/").
- Reduced motion keeps opacity and colour changes and removes movement (`--press: 1`, `--enter-y: 0`).

Admin charts follow the dataviz rules: one y-axis (never dual), legend plus direct labels, a
table view and CSV for every chart, colours `--c1`/`--c2` and status `--st-*` (validated), text
via `textContent` only (search terms are user input).

Course artwork: one line drawing per course in `public/art/<course-slug>.svg` (viewBox 320x200,
black 3px strokes, no fill, no text). It is applied with the `.course-art` utility as a CSS mask
(`style="--art: url(/art/<slug>.svg)"`), so it always takes the course accent and works in both
themes. A new course needs a new drawing; without one the art area is simply empty. Then run
`npm run og-images` for its link-preview image.

Course photos: `src/assets/courses/<course-slug>.jpg` (3:2, about 1500x1000), read through
`src/lib/course-photos.ts` and turned into responsive WebP by `astro:assets`. Where a photo exists
it replaces the drawing on the course card, the course page hero and the home NCERT band; the
drawing stays the fallback. Every photo needs an entry in `src/assets/courses/credits.json`
(title, author, licence, source); the About page lists them. Use only photos the owner holds or
that carry a reuse licence (CC0, CC BY, CC BY-SA, GODL-India): never images copied from search.

## How to work here

- Small, reviewable changes, each on its own branch and pull request; CI must pass before merge.
- Write tests with code (`tests/*.test.mjs`); run `npm run validate` after any content edit.
- Record in the PR description which task/prompt produced the change.
- Claude Code has no production credentials; secrets live in GitHub/Cloudflare secret stores.
- When a piece of work is finished, add it to `PROGRESS.md` (log and status table). Keep
  `HANDOVER.md` true when settings, workflows or operating steps change.
