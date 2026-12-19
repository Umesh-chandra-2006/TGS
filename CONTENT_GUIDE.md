# Content guide for the TGS team

You never need to touch code to keep the library current. Every change is a small edit to a file
in `src/content/`, reviewed in a pull request, and live within about 10 minutes of approval.

## Add or replace a notes file

1. Put the file on your computer (PDF, PPT or PPTX, under 50 MB; compress large scans first).
2. Run, with your own values:

   ```bash
   npm run manifest:add -- --file "C:/notes/percentages.pdf" --course ssc \
     --subject quantitative-aptitude --topic percentages \
     --title "Percentages: shortcuts and practice" \
     --description "Concepts, 40 solved examples and previous-year questions."
   ```

   For NCERT use `--course ncert --subject science --class 10` instead of `--topic`.
   Add `--language Telugu` for Telugu-medium notes.
3. This stages the file in `uploads/` and writes its entry (size, checksum, date) into
   `src/content/resources.json`. Running it again with the same title **replaces** the file.
4. Open a pull request. CI checks the entry and the file. A preview link shows the exact pages.
5. A reviewer opens the preview, checks the file is the right one under the right topic, and approves.
6. On merge, the file is uploaded to storage and the site rebuilds.

Course, subject and topic slugs are in `src/content/courses/<course>.json`.

## Import many files at once

Use this for the first big upload, or whenever a whole set of notes is ready.

1. Arrange the files in folders. Folder names can be the course, subject and topic names as you
   see them on the site; numbering like "01 " is ignored.

   ```text
   TGS notes/
     SSC/
       Quantitative Aptitude/
         Percentages/
           Shortcuts and tricks.pdf
           Percentages slides.pptx
           Telugu/
             Shortcuts and tricks.pdf        <- Telugu version
       English Language/
         Vocabulary list.pdf                 <- subject-level file, no topic
     NCERT/
       Class 10/
         Science/
           notes.pdf
   ```

   A file name ending in "telugu" or "te" (for example `Polity notes te.pdf`) is also marked Telugu.

2. Preview what will happen. Nothing is changed:

   ```bash
   npm run import -- --from "D:/TGS notes"
   ```

   The report lists every new file with its title and page count, totals per course, and every
   file it skipped with the reason (unknown folder name, renamed or damaged file, over 50 MB,
   already published). Fix the skipped ones and run it again.

3. Apply it, then check:

   ```bash
   npm run import -- --from "D:/TGS notes" --write --report import-report.md
   npm run validate
   ```

   Add `--add-topics` to create topic folders that are not on the site yet as new topics, and
   `--dev` to see the files on your local dev server.

4. Titles come from the file names. Polish them in `src/content/resources.json` if needed, then
   open a pull request and paste `import-report.md` into it. Import one course per pull request.

Running the import again is safe. Unchanged files are left alone. A changed file with the same
name in the same folder replaces the old version and keeps its link and title.

## Add a topic or subject

Edit `src/content/courses/<course>.json` and add an entry to `topics` (or `subjects`):

```json
{ "slug": "boats-and-streams", "title": "Boats and Streams", "tags": ["upstream", "downstream"] }
```

Slugs use lowercase letters, digits and hyphens. Never change a slug that is already live.

## Add a new course

Ask a developer to review this one, because it adds pages to the site.

1. Copy an existing file in `src/content/courses/`, name it `<slug>.json` (the slug is the
   course's address, e.g. `appsc-group-1` becomes `/courses/appsc-group-1/`), and change:
   `slug`, `short` (badge text, at most 5 characters), `title`, `fullTitle`, `order` (position
   in lists), `summary`, `exams`, `accent` (one of indigo, teal, sky, rose, violet, amber, green)
   and `subjects` with their `topics`.
2. Add a line drawing for it at `public/art/<slug>.svg` (see CLAUDE.md, "Course artwork").
   Until there is one, the course card simply has no picture.
   Optional: add a photo at `src/assets/courses/<slug>.jpg` (landscape, 3:2, about 1500x1000)
   and its credit in `src/assets/courses/credits.json`. It then replaces the drawing on the
   course card and course page. Use your own photos or ones with a reuse licence only.
3. Run `npm run validate`, then add files with `npm run import` as usual.

## Post an exam alert or current affairs entry

Add to the top of `src/content/alerts.json`:

```json
{
  "id": "ssc-cgl-2027-notification",
  "date": "2027-01-10",
  "title": "SSC CGL 2027 notification released",
  "summary": "Apply online by 9 February. Tier 1 exam expected in May.",
  "link": "https://ssc.gov.in/",
  "category": "exam-alert",
  "courses": ["ssc"],
  "tags": ["notification"]
}
```

Use `"category": "current-affairs"` for current affairs. Always link the official notice.

## Schedule daily questions

Add to `src/content/questions.json`, one per date (IST). `answer` is 0 for A, 1 for B, 2 for C, 3 for D.

```json
{
  "id": "q-2027-01-01",
  "date": "2027-01-01",
  "course": "ssc",
  "subject": "Reasoning",
  "stem": "Find the next number: 3, 9, 27, ?",
  "options": ["54", "72", "81", "90"],
  "answer": 2,
  "explanation": "Each term is multiplied by 3: 27 x 3 = 81."
}
```

Schedule a month ahead. If a day has no question, the latest earlier one is shown.

## Show an announcement banner

Add to `src/content/promos.json`. It shows at the top of every page (or only the listed courses'
pages) from `start` to `end`, Indian time. Students can close it; it then stays closed for them.

```json
{
  "id": "cgl-2027-notes",
  "text": "New: full SSC CGL 2027 notes for every Tier 1 topic.",
  "link": "/courses/ssc/",
  "cta": "Open SSC notes",
  "start": "2027-01-05",
  "end": "2027-01-31",
  "courses": [],
  "tone": "brand"
}
```

- `link`: a page on the site (`/courses/ssc/`) or a full `https://` address. Optional.
- `courses`: empty for every page, or course slugs such as `["ssc", "rrb"]`.
- `tone`: `brand` (indigo), `saffron` (highlight) or `course` (the course's own colour).
- Only one banner shows at a time: the first live one in the file. Keep text under 140 characters.
- The admin panel (Marketing tab) shows how often it was seen and clicked.

## Add an exam countdown

Add to `src/content/exams.json`. The home page shows the next four exams; each course page
shows its own. Exams disappear the day after their date.

```json
{ "id": "ssc-cgl-2027-tier-1", "name": "SSC CGL 2027 Tier 1", "course": "ssc", "date": "2027-06-15", "tentative": true, "link": "https://ssc.gov.in/" }
```

Set `"tentative": true` until the official notification gives the date; the card then says
"expected". Replace the four `Sample:` entries before launch.

## After adding a course: its link-preview image

Run `npm run og-images` (needs `npm ci` first). It draws `public/og/<course>.png`, the picture
WhatsApp and Telegram show when someone shares a page of that course. Commit the image.

## Copyright

Every file records its `source` and `licence`. Only publish material TGS wrote or has permission
to share. If someone reports a file, remove its entry from `resources.json` in a pull request the
same day, then investigate.
