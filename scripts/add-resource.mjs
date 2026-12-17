#!/usr/bin/env node
// Add (or replace) a notes file in one step: computes size and checksum, picks the storage
// key, stages the file under uploads/ for the deploy job to push to R2, and writes the entry
// into src/content/resources.json. Then open a pull request; CI validates it.
//
//   npm run manifest:add -- --file "C:/notes/percentages.pdf" --course ssc \
//       --subject quantitative-aptitude --topic percentages --title "Percentages: shortcuts"
//
// Options: --file --course --subject [--topic] [--class 6..12] --title [--description]
//          [--language English] [--source "TGS original notes"] [--licence "..."] [--id custom-id]
//          [--dev]  also copy into public/files so the local dev server can serve it
import { parseArgs } from 'node:util';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { resourceSchema } from '../src/lib/schema.mjs';

const { values: a } = parseArgs({
  options: {
    file: { type: 'string' }, course: { type: 'string' }, subject: { type: 'string' }, topic: { type: 'string' },
    class: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' },
    language: { type: 'string', default: 'English' }, source: { type: 'string', default: 'TGS original notes' },
    licence: { type: 'string', default: 'Free for personal study. Do not resell.' }, id: { type: 'string' },
    dev: { type: 'boolean', default: false },
  },
});
const need = ['file', 'course', 'subject', 'title'].filter((k) => !a[k]);
if (need.length) {
  console.error(`Missing: ${need.map((k) => '--' + k).join(', ')}\nSee the comment at the top of scripts/add-resource.mjs.`);
  process.exit(1);
}
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ext = path.extname(a.file).toLowerCase().replace('.', '');
if (!['pdf', 'ppt', 'pptx'].includes(ext)) {
  console.error('Only .pdf, .ppt and .pptx files are accepted.');
  process.exit(1);
}
const buf = await readFile(a.file);
const classLevel = a.class ? Number(a.class) : undefined;
const base = slugify(a.title);
const folder = [a.course, classLevel ? `class-${classLevel}` : a.subject, classLevel ? null : a.topic].filter(Boolean).join('/');
const storageKey = `${folder}/${classLevel ? a.subject + '-' : ''}${base}.${ext}`;
const id = a.id ?? slugify([a.course, classLevel, a.subject, a.topic, base].filter(Boolean).join('-')).slice(0, 110);

const entry = resourceSchema.parse({
  id, course: a.course, subject: a.subject, topic: a.topic, classLevel, title: a.title, description: a.description,
  type: ext === 'pdf' ? 'pdf' : 'ppt', sizeBytes: buf.length, storageKey,
  updated: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()),
  checksum: 'sha256:' + createHash('sha256').update(buf).digest('hex'),
  language: a.language, source: a.source, licence: a.licence,
});

const manifestPath = path.resolve('src/content/resources.json');
const list = JSON.parse(await readFile(manifestPath, 'utf8'));
const i = list.findIndex((r) => r.id === entry.id);
if (i >= 0) list[i] = { ...list[i], ...entry };
else list.push(entry);
await writeFile(manifestPath, JSON.stringify(list, null, 2) + '\n');

for (const dir of ['uploads', ...(a.dev ? ['public/files'] : [])]) {
  const dest = path.resolve(dir, storageKey);
  await mkdir(path.dirname(dest), { recursive: true });
  await copyFile(a.file, dest);
}
console.log(`${i >= 0 ? 'Replaced' : 'Added'} ${entry.id}\n  key: ${storageKey}\n  size: ${buf.length} bytes\nRun "npm run validate" and open a pull request.`);
