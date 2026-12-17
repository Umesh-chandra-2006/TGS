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

## Add a topic or subject

Edit `src/content/courses/<course>.json` and add an entry to `topics` (or `subjects`):

```json
{ "slug": "boats-and-streams", "title": "Boats and Streams", "tags": ["upstream", "downstream"] }
```

Slugs use lowercase letters, digits and hyphens. Never change a slug that is already live.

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

## Copyright

Every file records its `source` and `licence`. Only publish material TGS wrote or has permission
to share. If someone reports a file, remove its entry from `resources.json` in a pull request the
same day, then investigate.
