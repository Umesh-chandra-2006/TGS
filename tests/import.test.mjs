import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { planImport, applyPlan, countPages, formatCourse } from '../scripts/lib/import-plan.mjs';
import { crossCheck, resourceSchema } from '../src/lib/schema.mjs';

const courses = readdirSync('src/content/courses').map((f) => JSON.parse(readFileSync(`src/content/courses/${f}`, 'utf8')));
const resources = JSON.parse(readFileSync('src/content/resources.json', 'utf8'));
const pdf = (n = 1, salt = '') => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Pages /Count ${n} /Kids [] >> endobj\n% ${salt}\n%%EOF`);
const pptx = (salt = '') => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(`ppt/slides/slide1.xml ppt/slides/slide2.xml ${salt}`)]);
const plan = (files, options, existing = resources) =>
  planImport({ files, courses, resources: existing, options: { today: '2026-12-17', ...options } });

test('maps course, subject and topic folders by title or slug, with numbering', () => {
  const p = plan([
    { path: '01 SSC/Quantitative Aptitude/02. Time and Work/Shortcuts and tricks.pdf', buf: pdf(12, 'a') },
    { path: 'si/indian-polity/fundamental-rights/notes.pptx', buf: pptx('b') },
  ], {}, []);
  assert.equal(p.skipped.length, 0, JSON.stringify(p.skipped));
  const [a, b] = p.added.map((x) => x.entry).sort((x, y) => x.course.localeCompare(y.course));
  assert.equal(b.id, 'ssc-quantitative-aptitude-time-and-work-shortcuts-and-tricks');
  assert.equal(b.storageKey, 'ssc/quantitative-aptitude/time-and-work-shortcuts-and-tricks.pdf');
  assert.equal(b.title, 'Shortcuts and tricks');
  assert.equal(plan([{ path: 'rrb/general-science/physics/Physics - one-liners_v2 telugu.pdf', buf: pdf(1, 'ol') }], {}, []).added[0].entry.title, 'Physics: one-liners v2');
  assert.equal(b.pages, 12);
  assert.equal(a.storageKey, 'si/indian-polity/fundamental-rights-slides.pptx');
  assert.equal(a.type, 'ppt');
  assert.equal(a.title, 'Fundamental Rights and Duties: slides');
  assert.equal(a.pages, 2);
  for (const e of [a, b]) resourceSchema.parse(e);
});

test('NCERT class folders and the naming rule ncert/class-<n>/<subject>-<kind>', () => {
  const p = plan([{ path: 'NCERT/Class 10/Science/notes.pdf', buf: pdf(3, 'n') }], {}, []);
  const e = p.added[0].entry;
  assert.equal(e.id, 'ncert-10-science-notes');
  assert.equal(e.storageKey, 'ncert/class-10/science-notes.pdf');
  assert.equal(e.classLevel, 10);
  assert.equal(e.title, 'Science (Class 10): notes');
});

test('NCERT subject not taught in that class is skipped', () => {
  const p = plan([{ path: 'ncert/class-6/physics/notes.pdf', buf: pdf(1, 'x') }]);
  assert.equal(p.added.length, 0);
  assert.match(p.skipped[0].reason, /not listed for Class 6/);
});

test('Telugu from a language folder or a file-name suffix', () => {
  const p = plan([
    { path: 'ssc/reasoning/coding-decoding/Telugu/notes.pdf', buf: pdf(1, 't1') },
    { path: 'ssc/reasoning/coding-decoding/practice set te.pdf', buf: pdf(1, 't2') },
  ]);
  const [x, y] = p.added.map((a) => a.entry);
  assert.equal(y.language, 'Telugu');
  assert.equal(y.storageKey, 'ssc/reasoning/coding-decoding-notes-te.pdf');
  assert.equal(x.language, 'Telugu');
  assert.equal(x.storageKey, 'ssc/reasoning/coding-decoding-practice-set-te.pdf');
});

test('skips unknown folders, fake files and unsupported types with reasons', () => {
  const p = plan([
    { path: 'upsc/polity/notes.pdf', buf: pdf() },
    { path: 'ssc/no-such-subject/notes.pdf', buf: pdf() },
    { path: 'ssc/reasoning/no-such-topic/notes.pdf', buf: pdf() },
    { path: 'ssc/reasoning/renamed.pdf', buf: Buffer.from('not a pdf') },
    { path: 'ssc/reasoning/notes.docx', buf: Buffer.from('x') },
    { path: 'ssc/reasoning/Thumbs.db', buf: Buffer.from('x') },
  ]);
  assert.equal(p.added.length, 0);
  assert.equal(p.ignored.length, 1);
  const reasons = p.skipped.map((s) => s.reason).join('\n');
  for (const r of [/unknown course folder "upsc"/, /unknown subject "no-such-subject"/, /unknown topic "no-such-topic"/, /not a real \.pdf/, /unsupported file type \.docx/])
    assert.match(reasons, r);
});

test('--add-topics creates the topic and the result passes the cross-check', () => {
  const p = plan([{ path: 'ssc/reasoning/03 Seating Arrangement/notes.pdf', buf: pdf(1, 'sa') }], { addTopics: true });
  assert.deepEqual(p.newTopics[0], { course: 'ssc', subject: 'reasoning', topic: { slug: 'seating-arrangement', title: 'Seating Arrangement', tags: [] } });
  const { changedCourses, manifest } = applyPlan(p, courses, resources);
  const all = courses.map((c) => changedCourses.get(c.slug) ?? c);
  assert.deepEqual(crossCheck({ courses: all, resources: manifest, alerts: [], questions: [] }), []);
});

test('re-import is idempotent; a changed file replaces the entry and keeps its title and id', () => {
  const sample = readFileSync('public/files/ssc/quantitative-aptitude/percentages-notes.pdf');
  const same = plan([{ path: 'ssc/quantitative-aptitude/percentages/notes.pdf', buf: sample }]);
  assert.equal(same.unchanged.length, 1);
  assert.equal(same.added.length + same.replaced.length, 0);

  const changed = plan([{ path: 'ssc/quantitative-aptitude/percentages/notes.pdf', buf: pdf(5, 'v2') }]);
  const r = changed.replaced[0].entry;
  const old = resources.find((x) => x.id === 'ssc-quantitative-aptitude-percentages-notes');
  assert.equal(r.id, old.id);
  assert.equal(r.title, old.title);
  assert.equal(r.pages, 5);
  assert.notEqual(r.checksum, old.checksum);
});

test('the same bytes are never published twice', () => {
  const sample = readFileSync('public/files/ssc/quantitative-aptitude/percentages-notes.pdf');
  const p = plan([
    { path: 'ssc/quantitative-aptitude/geometry/copy.pdf', buf: sample },
    { path: 'ssc/reasoning/a.pdf', buf: pdf(1, 'dup') },
    { path: 'ssc/reasoning/b.pdf', buf: pdf(1, 'dup') },
  ]);
  const reasons = p.skipped.map((s) => s.reason).join('\n');
  assert.match(reasons, /already published as ssc-quantitative-aptitude-percentages-notes/);
  assert.match(reasons, /identical to ssc\/reasoning\/a\.pdf/);
});

test('page count reads the real sample files', () => {
  const r = resources.find((x) => x.type === 'pdf' && x.pages);
  assert.equal(countPages('pdf', readFileSync(`public/files/${r.storageKey}`)), r.pages);
  const s = resources.find((x) => x.storageKey.endsWith('.pptx') && x.pages);
  assert.equal(countPages('pptx', readFileSync(`public/files/${s.storageKey}`)), s.pages);
});

test('course formatter keeps the house style byte for byte', () => {
  for (const f of readdirSync('src/content/courses')) {
    const s = readFileSync(`src/content/courses/${f}`, 'utf8').replace(/\r/g, '');
    assert.equal(formatCourse(JSON.parse(s)), s, f);
  }
});

test('CLI dry run reports and changes nothing', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'tgs-import-'));
  try {
    mkdirSync(path.join(dir, 'SSC', 'Reasoning', 'Coding Decoding'), { recursive: true });
    writeFileSync(path.join(dir, 'SSC', 'Reasoning', 'Coding Decoding', 'Practice set 1.pdf'), pdf(4, 'cli'));
    copyFileSync('public/files/ssc/quantitative-aptitude/percentages-notes.pdf', path.join(dir, 'stray.pdf'));
    const before = readFileSync('src/content/resources.json', 'utf8');
    const out = execFileSync(process.execPath, ['scripts/import-folder.mjs', '--from', dir], { encoding: 'utf8' });
    assert.match(out, /\*\*1 new\*\*/);
    assert.match(out, /ssc-reasoning-coding-decoding-practice-set-1/);
    assert.match(out, /stray\.pdf \| file is not inside a course folder/);
    assert.match(out, /Dry run: nothing was changed/);
    assert.equal(readFileSync('src/content/resources.json', 'utf8'), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
