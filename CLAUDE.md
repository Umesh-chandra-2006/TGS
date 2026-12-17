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
- **API** (optional): Cloudflare Worker in `worker/` for `/api/qotd`, `/api/hit`, `/api/counts`.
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
| Full build (validate, Astro, Pagefind) | `npm run build` |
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

## Naming rules

- Slugs and ids: lowercase, digits, single hyphens (`time-and-work`).
- Storage keys: `<course>/<subject>/<topic>-<kind>.pdf`, NCERT: `ncert/class-<n>/<subject>-<kind>.pdf`.
- Resource ids: `<course>-<subject>-<topic>-<kind>` (`ncert-<n>-<subject>-<kind>`).
- **Never rename a published `id` or `storageKey`**: they are public URLs that students share.

## Never change without the owner's explicit approval

- Hosting and deploy config: `.github/workflows/*`, `worker/wrangler.toml`, `public/_headers`.
- Public URLs: route structure under `src/pages/`, existing resource ids and storage keys.
- Analytics and privacy behaviour: `src/scripts/client.ts` tracking, the analytics beacon, the
  privacy page. The site must never set cookies or collect personal data.
- The content schema's required fields.

## Design system (`src/styles/global.css`)

"Calm study desk": warm paper background, deep indigo brand, one saffron highlight, a per-course
accent (`accent-<name>` classes set `--a` / `--a-soft`). Mobile first, 44px tap targets, bottom tab
bar under 860px. Light and dark themes via `data-theme` on `<html>`.

Motion follows the `emil-design-eng` skill (`.agents/skills/emil-design-eng/SKILL.md`):
- Use the tokens `--ease-out`, `--ease-in-out`, `--t-press`, `--t-hover`, `--t-enter`; never
  `transition: all`, never `ease-in`, UI animations under 300ms.
- Every pressable element scales on `:active` (`scale(var(--press))`, 0.97; large cards 0.985).
- Hover effects live inside `@media (hover: hover) and (pointer: fine)`.
- Entrances use `@starting-style` (the `.enter` utility) and only for content a user action
  reveals. No animation for keyboard-driven or per-keystroke changes (search, filters, "/").
- Reduced motion keeps opacity and colour changes and removes movement (`--press: 1`, `--enter-y: 0`).

Course artwork: one line drawing per course in `public/art/<course-slug>.svg` (viewBox 320x200,
black 3px strokes, no fill, no text). It is applied with the `.course-art` utility as a CSS mask
(`style="--art: url(/art/<slug>.svg)"`), so it always takes the course accent and works in both
themes. A new course needs a new drawing; without one the art area is simply empty.

## How to work here

- Small, reviewable changes, each on its own branch and pull request; CI must pass before merge.
- Write tests with code (`tests/*.test.mjs`); run `npm run validate` after any content edit.
- Record in the PR description which task/prompt produced the change.
- Claude Code has no production credentials; secrets live in GitHub/Cloudflare secret stores.
- When a piece of work is finished, add it to `PROGRESS.md` (log and status table). Keep
  `HANDOVER.md` true when settings, workflows or operating steps change.
