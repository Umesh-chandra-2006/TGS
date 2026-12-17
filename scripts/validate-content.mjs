#!/usr/bin/env node
// Content check run before every build and in CI on every pull request.
// Validates courses, the resource manifest, alerts and questions against the schema,
// cross-checks references, and (when files are local) verifies size and checksum.
//
//   node scripts/validate-content.mjs            schema + references (+ local files if present)
//   node scripts/validate-content.mjs --files    also require every file to exist locally
import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  coursesFileSchema,
  resourcesFileSchema,
  alertsFileSchema,
  questionsFileSchema,
  promosFileSchema,
  examsFileSchema,
  crossCheck,
} from '../src/lib/schema.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = path.join(root, 'src', 'content');
// FILES_DIR=uploads checks files staged for upload; default checks local sample files.
const filesDir = path.resolve(root, process.env.FILES_DIR || path.join('public', 'files'));
const requireFiles = process.argv.includes('--files');

const readJson = async (p) => JSON.parse(await readFile(p, 'utf8'));
const errors = [];

function check(schema, data, label) {
  const result = schema.safeParse(data);
  if (!result.success) {
    for (const issue of result.error.issues) {
      const where = issue.path.length ? issue.path.join('.') : '(root)';
      errors.push(`${label} ${where}: ${issue.message}`);
    }
    return [];
  }
  return result.data;
}

const courseFiles = (await readdir(path.join(content, 'courses'))).filter((f) => f.endsWith('.json'));
const rawCourses = [];
for (const f of courseFiles) {
  const c = await readJson(path.join(content, 'courses', f));
  if (c.slug && `${c.slug}.json` !== f) errors.push(`courses/${f}: file name must be "${c.slug}.json"`);
  rawCourses.push(c);
}
const courses = check(coursesFileSchema, rawCourses, 'courses');
const resources = check(resourcesFileSchema, await readJson(path.join(content, 'resources.json')), 'resources.json');
const alerts = check(alertsFileSchema, await readJson(path.join(content, 'alerts.json')), 'alerts.json');
const questions = check(questionsFileSchema, await readJson(path.join(content, 'questions.json')), 'questions.json');
const promos = check(promosFileSchema, await readJson(path.join(content, 'promos.json')), 'promos.json');
const exams = check(examsFileSchema, await readJson(path.join(content, 'exams.json')), 'exams.json');

if (!errors.length) errors.push(...crossCheck({ courses, resources, alerts, questions, promos, exams }));

// File integrity: when a file is present locally (sample files or a staged upload),
// its size and checksum must match the manifest.
let checkedFiles = 0;
for (const r of resources) {
  const p = path.join(filesDir, r.storageKey);
  if (!existsSync(p)) {
    if (requireFiles) errors.push(`resource ${r.id}: file missing at ${path.relative(root, filesDir)}/${r.storageKey}`);
    continue;
  }
  const buf = await readFile(p);
  const sum = 'sha256:' + createHash('sha256').update(buf).digest('hex');
  const { size } = await stat(p);
  if (size !== r.sizeBytes) errors.push(`resource ${r.id}: sizeBytes ${r.sizeBytes} but file is ${size}`);
  if (sum !== r.checksum) errors.push(`resource ${r.id}: checksum does not match the file`);
  // Magic-number check: the file must really be what its type says.
  const head = buf.subarray(0, 4).toString('latin1');
  if (r.type === 'pdf' && head !== '%PDF') errors.push(`resource ${r.id}: file is not a PDF`);
  if (r.type === 'ppt' && r.storageKey.endsWith('.pptx') && head !== 'PK\u0003\u0004')
    errors.push(`resource ${r.id}: file is not a PPTX`);
  checkedFiles++;
}

if (errors.length) {
  console.error(`\nContent check failed with ${errors.length} problem(s):\n`);
  for (const e of errors) console.error('  - ' + e);
  console.error('');
  process.exit(1);
}
console.log(
  `Content OK: ${courses.length} courses, ${resources.length} resources (${checkedFiles} files verified), ` +
    `${alerts.length} alerts, ${questions.length} questions, ${promos.length} promos, ${exams.length} exams.`,
);
