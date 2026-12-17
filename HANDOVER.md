# TGS website: handover

For the TGS owner and whoever maintains the site next. It explains what exists, how to take it
live, every setting, and how to run it day to day. Status and history are in
[PROGRESS.md](PROGRESS.md).

_Last updated: 17 December 2026._

## 1. What you are receiving

A free, login-free website where students open or download TGS exam notes (PDF and PPT) for
SSC, Sub-Inspector, Police Constable, Railway (RRB), Intelligence Bureau, Group 2 and NCERT
Classes 6 to 12, plus exam alerts, current affairs, a daily question and a WhatsApp mentor link.

| Item | Where |
| --- | --- |
| Source code and content | GitHub: `Umesh-chandra-2006/TGS`, branch `main` |
| Hosting (once set up) | Cloudflare Pages (pages), Cloudflare R2 (note files), optional Cloudflare Worker (counts) |
| Specification | Project proposal and HLD (`TGS_website_project_proposal_and_HLD.md`, supplied by TGS) |
| Content team guide | [CONTENT_GUIDE.md](CONTENT_GUIDE.md) |
| Developer guide | [README.md](README.md), [CLAUDE.md](CLAUDE.md) |

**State today:** every feature in the HLD is built and checked, and CI passes. The site is **not
live**: no Cloudflare account is connected, and the notes, alerts, WhatsApp number, e-mail
address and domain are placeholders.

## 2. How it works, in one minute

```text
TGS team ──edits content / runs import──► GitHub pull request ──CI checks──► review ──► merge to main
                                                                                         │
                         Deploy workflow: upload new files to R2, build every page, check links,
                         check page size, publish to Cloudflare Pages (atomic, can be rolled back)
                                                                                         │
Student phone ──► Cloudflare CDN ──► static pages (HTML/CSS, tiny scripts, in-browser search)
                                └──► note files from R2 (files.<domain>)
```

- There is **no database and no server**. Every page is generated from the JSON files in
  `src/content/` at build time, so content changes are just reviewed edits to those files.
- The site sets **no cookies** and stores **no personal data**. The daily-question streak lives
  only in the student's own browser.
- The site rebuilds itself **every night at 00:05 IST**, so the daily question and dates roll
  over without anyone touching it.

## 3. Accounts and access to set up

| Account | Who should own it | Needed for |
| --- | --- | --- |
| GitHub repository (admin) | TGS owner, plus one second admin | Code, reviews, secrets, workflows |
| Cloudflare account | TGS owner (with two-factor) | Domain DNS, Pages, R2, Worker, analytics |
| Domain registrar | TGS owner | The domain (point its nameservers to Cloudflare) |
| Second storage account (Backblaze B2, AWS S3 or another Cloudflare account) | TGS owner | Weekly off-site backup |
| WhatsApp number for mentors | TGS | Mentor click-to-chat |

Turn on two-factor authentication for everyone with GitHub or Cloudflare access.

## 4. Go-live checklist

Work through these in order. Each step says how to check it worked.

1. **Domain on Cloudflare.** Add the domain to Cloudflare and switch the registrar's
   nameservers. _Check:_ the domain shows "Active" in Cloudflare.
2. **Pages project.** Cloudflare > Workers & Pages > Create > Pages > "Direct upload", name it
   (e.g. `tgs`). Add the custom domain (e.g. `tgs.in` and `www`). Do not connect Git: GitHub
   Actions deploys. _Check:_ the project exists; remember its name for `PAGES_PROJECT`.
3. **R2 bucket for files.** Cloudflare > R2 > Create bucket (e.g. `tgs-files`). Settings >
   Custom domain: `files.<domain>`. _Check:_ the bucket shows the domain as "Active".
4. **API token for deploys.** Cloudflare > My profile > API tokens > Create custom token with
   *Account > Cloudflare Pages > Edit* and *Account > Workers R2 Storage > Edit*, limited to this
   account. Copy the token and the Account ID (shown on the account home page).
5. **GitHub secrets and variables.** Repository > Settings > Secrets and variables > Actions.
   Add everything marked "go-live" in section 5. _Check:_ run Actions > Deploy > "Run workflow";
   the "Deploy to Cloudflare Pages" step now runs instead of being skipped.
6. **Upload the real notes.** Follow CONTENT_GUIDE.md, "Import many files at once", one course
   per pull request. The first deploy after each merge uploads the files to R2. _Check:_ open a
   note page on the live site and press Open.
7. **Real details.** Set `PUBLIC_WHATSAPP_NUMBER` and `PUBLIC_CONTACT_EMAIL`, and replace the
   sample alerts and questions (`src/content/alerts.json`, `questions.json`). Delete the sample
   files (`public/files/`) and their entries in `src/content/resources.json` once real files
   cover each course, in their own pull request.
8. **Branch protection.** Settings > Branches > add a rule for `main`: require a pull request,
   one approval and the `check` status (CI). _Check:_ a direct push to `main` is refused.
9. **Notifications.** Each admin: GitHub > Settings > Notifications > Actions > "Send
   notifications for failed workflows only" (e-mail on). Failed deploys, uptime checks and
   backups then reach you by e-mail.
10. **Uptime monitor (recommended).** GitHub's 5-minute schedule can run late. Add a free
    UptimeRobot or Cloudflare Health Check on the home page and on one file URL, alerting by
    e-mail or WhatsApp. Optionally set `ALERT_WEBHOOK_URL` for Slack or Discord.
11. **Analytics (optional, F9).** Cloudflare > Web Analytics > add the site, copy the token
    into `PUBLIC_CF_ANALYTICS_TOKEN`. Cookie-free page views per page.
12. **Download counts (optional, F9).** In `worker/wrangler.toml` set the real domain and a KV
    namespace id (Cloudflare > Workers KV > Create), then from `worker/` run
    `npx wrangler login` and `npx wrangler deploy`. Set `PUBLIC_API_BASE_URL` to the site
    address. Add a rate-limit rule (Security > WAF > Rate limiting) on `/api/hit`, for example
    30 requests per minute per IP. _Check:_ `https://<domain>/api/health` returns OK.
13. **Backups.** Create a read-only R2 API token (R2 > Manage API tokens) and a bucket at the
    second provider, then add the "backup" settings from section 5. _Check:_ Actions > Backup >
    "Run workflow" finishes without the "Backup incomplete" warning.
14. **Before announcing.** Legal review of the privacy page under India's DPDP rules; confirm
    the source and licence of every file; load test if a big exam-notification day is coming.

## 5. Every setting

Repository **variables** (Settings > Secrets and variables > Actions > Variables):

| Name | Example | Used by | When |
| --- | --- | --- | --- |
| `SITE_URL` | `https://tgs.in` | Build (canonical links, sitemap), Uptime | Go-live |
| `PAGES_PROJECT` | `tgs` | Deploy, Preview | Go-live |
| `R2_BUCKET` | `tgs-files` | Deploy (upload), Backup (download) | Go-live |
| `PUBLIC_FILES_BASE_URL` | `https://files.tgs.in` | Build (file links), Weekly (dead files) | Go-live. Must start with `http` for the sample files to stop being deployed |
| `PUBLIC_WHATSAPP_NUMBER` | `919876543210` | Build (mentor buttons) | Go-live. Country code, no `+` or spaces |
| `PUBLIC_CONTACT_EMAIL` | `contact@tgs.in` | Build (privacy, takedown) | Go-live |
| `PUBLIC_API_BASE_URL` | `https://tgs.in` | Build, Uptime | Optional (Worker) |
| `PUBLIC_CF_ANALYTICS_TOKEN` | token | Build (analytics beacon) | Optional |
| `BACKUP_BUCKET` | `tgs-backup` | Backup | Backups |
| `BACKUP_S3_ENDPOINT` | `https://s3.eu-central-003.backblazeb2.com` | Backup | Backups |
| `BACKUP_REGION` | `eu-central-003` | Backup | Only if the provider needs it |

Repository **secrets** (same page, Secrets tab):

| Name | What | When |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Token from go-live step 4 | Go-live |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account id | Go-live |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Read-only R2 S3 credentials | Backups |
| `BACKUP_ACCESS_KEY_ID`, `BACKUP_SECRET_ACCESS_KEY` | Write credentials for the backup bucket | Backups |
| `ALERT_WEBHOOK_URL` | Slack or Discord incoming webhook | Optional |

Other places with settings:

- `worker/wrangler.toml`: Worker domain and KV namespace id (placeholders today).
- `src/config/site.ts`: site name, tagline and the defaults used when a variable is empty.
- `public/_headers`: security headers and caching. If you add third-party scripts or images,
  the Content-Security-Policy there must allow them.

Never commit a secret to the repository. `.env` files are ignored by Git; `.env.example`
lists what can be set locally.

## 6. Automated jobs

| Workflow | Runs | Does | If it fails |
| --- | --- | --- | --- |
| CI | Every pull request and push to `main` | Content check, tests, build, link check, page-size budget, security audit | Read the failed step; fix in the pull request |
| Preview | Every pull request (not Dependabot) | Publishes a preview copy to check before merging | Usually Cloudflare settings |
| Deploy | Merge to `main`, nightly 00:05 IST, manual | Uploads new files to R2, builds, checks, publishes | Live site stays on the last good version |
| Uptime | Every 5 minutes | Home page, one file, API health | Site or file host is down: check Cloudflare status, then roll back |
| Backup | Sundays 02:30 IST, manual | Repository bundle; R2 files copied off-site | Check the backup credentials |
| Weekly checks | Mondays 09:00 IST | Security audit, outdated packages, every file link | Dead files: re-upload or fix the manifest |
| Dependabot | Weekly | Opens update pull requests | Merge when CI passes; read notes for major versions |

## 7. Day-to-day operations

| Task | How |
| --- | --- |
| Add or replace notes | CONTENT_GUIDE.md: `npm run manifest:add` (one file) or `npm run import` (folder) |
| Post an exam alert or current affairs | Edit `src/content/alerts.json` in a pull request |
| Schedule daily questions | Add a month at a time to `src/content/questions.json` (one per date, IST). Sample questions end on 31 Dec 2026 |
| Review a content pull request | Open the preview link, check the file is right and under the right topic, approve |
| Remove a file (copyright claim) | Delete its entry from `resources.json` the same day in a pull request; delete the object in R2 after merging |
| Roll back a bad release | Cloudflare > Pages > project > Deployments > previous deployment > "Rollback to this deployment" |
| Restore from backup | Code: `git clone tgs-repo-<date>.bundle tgs`. Files: `aws s3 sync s3://<backup-bucket>/files s3://<r2-bucket> --endpoint-url https://<account-id>.r2.cloudflarestorage.com` |
| Rename a course, subject or topic title | Change `title` only. **Never change a published slug, id or storage key**: they are links students have shared |

## 8. For the next developer

- **Node 22.23.4 or newer** is required (Astro 7.5). `npm ci`, then `npm run dev`.
- Everything CI runs: `npm run build` then `npm run check`.
- Read [CLAUDE.md](CLAUDE.md) first: naming rules, what needs the owner's approval (workflows,
  headers, routes, analytics), and the design and motion rules.
- Pages only read content through `src/lib/catalog.ts`; the content rules live in
  `src/lib/schema.mjs` and run before every build.
- Tests are in `tests/` (`node --test`). Add tests with every change.

## 9. Known limitations

- **Files pass through Git.** New files are committed under `uploads/` before the deploy
  pushes them to R2. Fine for a few GB; import one course per pull request. If the library grows
  much larger, move uploads to a direct R2 upload (or Git LFS).
- **Scheduled jobs can be late.** GitHub runs schedules on a best-effort basis, so the external
  uptime monitor in go-live step 10 is recommended.
- **Download counts are approximate** (Worker KV increments are not atomic). Fine for
  popularity; not for billing.
- **English interface.** Telugu notes are supported and filterable, but menus and labels are
  English only.
- **No access control.** Every file is public by design. Restricted or paid notes would need
  signed links (in the HLD as an option if abuse appears).
- The Worker, the Cloudflare deploy step and the backup copy have never run against a real
  account; their first runs should be watched.

## 10. Open questions from the HLD

- [ ] Named owner who approves content and releases, and a second reviewer
- [ ] How many files exist, in which formats, total size (the import report answers this)
- [ ] Domain name, WhatsApp number and contact e-mail
- [ ] Is the timeline and the monthly cost cap (under INR 1,000 at 50,000 visitors) acceptable?
- [ ] Are any resources restricted or paid?
- [ ] Who confirms the licence of each source document?

## 11. Contacts

| Role | Name | Contact |
| --- | --- | --- |
| Owner (approves releases) | _to be named_ | |
| Second reviewer | _to be named_ | |
| Content lead | _to be named_ | |
| Technical maintainer | _to be named_ | |
