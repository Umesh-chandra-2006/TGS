#!/usr/bin/env node
// Bulk import: turns a folder of TGS notes into manifest entries in one go.
// Dry run by default: prints what it would add, replace or skip, and changes nothing.
//
//   npm run import -- --from "D:/TGS notes"                 preview (no changes)
//   npm run import -- --from "D:/TGS notes" --write         stage files and update the manifest
//
// Folder layout (folder names may be the slug or the title; "01 " numbering is ignored):
//   <course>/<subject>/<topic>/<file>.pdf     e.g. SSC/Quantitative Aptitude/Percentages/shortcuts.pdf
//   <course>/<subject>/<file>.pdf             subject-level file, no topic
//   ncert/class-10/<subject>/<file>.pdf       NCERT
// A "Telugu" or "Hindi" folder at the end, or a file name ending in "telugu"/"te", sets the language.
//
// Options:
//   --write          apply: copy files into uploads/ (pushed to storage on deploy) and update
//                    src/content/resources.json
//   --dev            with --write, also copy into public/files so `npm run dev` serves them
//   --add-topics     create unknown topic folders as new topics in the course file
//   --report <file>  also save the report as Markdown (handy for the pull request)
//   --language, --source, --licence   defaults for new entries
//
// Re-running is safe: the same file in the same folder always gets the same id. Unchanged files
// are left alone; a changed file under the same name replaces the old version (same public URL).
import { parseArgs } from 'node:util';
import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crossCheck } from '../src/lib/schema.mjs';
import { planImport, applyPlan, formatCourse } from './lib/import-plan.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { values: a } = parseArgs({
  options: {
    from: { type: 'string' }, write: { type: 'boolean', default: false }, dev: { type: 'boolean', default: false },
    'add-topics': { type: 'boolean', default: false }, report: { type: 'string' },
    language: { type: 'string' }, source: { type: 'string' }, licence: { type: 'string' },
  },
});
if (!a.from) {
  console.error('Missing --from <folder>. See the comment at the top of scripts/import-folder.mjs.');
  process.exit(1);
}
const from = path.resolve(a.from);
if (!(await stat(from).catch(() => null))?.isDirectory()) {
  console.error(`Not a folder: ${from}`);
  process.exit(1);
}

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!e.name.startsWith('.')) yield* walk(p); }
    else if (e.isFile()) yield p;
  }
}
const files = [];
for await (const p of walk(from)) files.push({ path: path.relative(from, p).split(path.sep).join('/'), buf: await readFile(p) });

const content = path.join(root, 'src', 'content');
const courseNames = (await readdir(path.join(content, 'courses'))).filter((f) => f.endsWith('.json'));
const courses = await Promise.all(courseNames.map(async (f) => JSON.parse(await readFile(path.join(content, 'courses', f), 'utf8'))));
const manifestPath = path.join(content, 'resources.json');
const resources = JSON.parse(await readFile(manifestPath, 'utf8'));

const options = { addTopics: a['add-topics'] };
for (const k of ['language', 'source', 'licence']) if (a[k]) options[k] = a[k];
const plan = planImport({ files, courses, resources, options });

// ---- Report -----------------------------------------------------------------------------
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const incoming = [...plan.added, ...plan.replaced];
const lines = [];
lines.push(`# Import report: ${path.basename(from)}`, '');
lines.push(`Scanned ${files.length} files: **${plan.added.length} new**, **${plan.replaced.length} replaced**, ${plan.unchanged.length} unchanged, **${plan.skipped.length} skipped**${plan.ignored.length ? `, ${plan.ignored.length} system files ignored` : ''}.`, '');
const byCourse = new Map();
for (const { entry } of incoming) {
  const c = byCourse.get(entry.course) ?? { n: 0, bytes: 0, pdf: 0, ppt: 0 };
  c.n++; c.bytes += entry.sizeBytes; c[entry.type]++;
  byCourse.set(entry.course, c);
}
if (byCourse.size) {
  lines.push('| Course | Files | PDF | PPT | Size |', '| --- | ---: | ---: | ---: | ---: |');
  for (const [c, v] of [...byCourse].sort()) lines.push(`| ${c} | ${v.n} | ${v.pdf} | ${v.ppt} | ${mb(v.bytes)} |`);
  const total = incoming.reduce((s, x) => s + x.entry.sizeBytes, 0);
  lines.push(`| **Total** | **${incoming.length}** | | | **${mb(total)}** |`, '');
  if (total > 500 * 1048576)
    lines.push(`> Note: ${mb(total)} will be committed through uploads/. Import one course per pull request to keep each review and push small.`, '');
}
if (plan.newTopics.length) {
  lines.push('## New topics', '');
  for (const n of plan.newTopics) lines.push(`- ${n.course} / ${n.subject}: **${n.topic.title}** (\`${n.topic.slug}\`)`);
  lines.push('');
}
const table = (title, rows) => {
  if (!rows.length) return;
  lines.push(`## ${title}`, '', '| File | Id | Title | Pages |', '| --- | --- | --- | ---: |');
  for (const { path: p, entry } of rows) lines.push(`| ${p} | \`${entry.id}\` | ${entry.title} | ${entry.pages ?? ''} |`);
  lines.push('');
};
table('New', plan.added);
table('Replaced (new version, same link)', plan.replaced);
if (plan.skipped.length) {
  lines.push('## Skipped: fix these and run again', '', '| File | Reason |', '| --- | --- |');
  for (const s of plan.skipped) lines.push(`| ${s.path} | ${s.reason} |`);
  lines.push('');
}
const report = lines.join('\n');
console.log(report);
if (a.report) await writeFile(path.resolve(a.report), report + '\n');

// ---- Apply ------------------------------------------------------------------------------
const { changedCourses, manifest } = applyPlan(plan, courses, resources);
const finalCourses = courses.map((c) => changedCourses.get(c.slug) ?? c);
const errors = crossCheck({ courses: finalCourses, resources: manifest, alerts: [], questions: [] });
if (errors.length) {
  console.error('\nThe result would not pass the content check, so nothing was written:\n  ' + errors.join('\n  '));
  process.exit(1);
}
if (!a.write) {
  console.log(incoming.length || plan.newTopics.length ? '\nDry run: nothing was changed. Add --write to apply.' : '\nNothing to import.');
  process.exit(0);
}
for (const [slug, c] of changedCourses) await writeFile(path.join(content, 'courses', `${slug}.json`), formatCourse(c));
if (incoming.length) await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
for (const { entry, buf } of incoming) {
  for (const dir of ['uploads', ...(a.dev ? [path.join('public', 'files')] : [])]) {
    const dest = path.join(root, dir, entry.storageKey);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, buf);
  }
}
console.log(`\nWrote ${incoming.length} files to uploads/${a.dev ? ' and public/files/' : ''}, updated resources.json${changedCourses.size ? ` and ${changedCourses.size} course file(s)` : ''}.`);
console.log('Next: run "npm run validate", review the titles in resources.json, and open a pull request.');
