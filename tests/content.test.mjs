import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { crossCheck, resourceSchema, courseSchema } from '../src/lib/schema.mjs';

const courses = readdirSync('src/content/courses').map((f) => JSON.parse(readFileSync(`src/content/courses/${f}`, 'utf8')));
const resources = JSON.parse(readFileSync('src/content/resources.json', 'utf8'));
const alerts = JSON.parse(readFileSync('src/content/alerts.json', 'utf8'));
const questions = JSON.parse(readFileSync('src/content/questions.json', 'utf8'));

test('content passes the validator', () => {
  execFileSync(process.execPath, ['scripts/validate-content.mjs'], { stdio: 'pipe' });
});

test('every course parses and NCERT is a course group', () => {
  for (const c of courses) courseSchema.parse(c);
  const ncert = courses.find((c) => c.slug === 'ncert');
  assert.equal(ncert.group, 'ncert');
  for (const s of ncert.subjects) assert.ok(s.classes?.length, `${s.slug} lists its classes`);
});

test('all seven required courses exist (F1)', () => {
  const slugs = courses.map((c) => c.slug).sort();
  assert.deepEqual(slugs, ['group-2', 'ib', 'ncert', 'pc', 'rrb', 'si', 'ssc']);
});

test('cross-check catches an unknown subject', () => {
  const bad = { ...resources[0], id: 'x-bad', storageKey: 'x/bad.pdf', subject: 'no-such-subject' };
  const errs = crossCheck({ courses, resources: [...resources, bad], alerts, questions });
  assert.ok(errs.some((e) => e.includes('unknown subject')));
});

test('cross-check catches a duplicate storage key', () => {
  const dup = { ...resources[0], id: 'x-dup' };
  const errs = crossCheck({ courses, resources: [...resources, dup], alerts, questions });
  assert.ok(errs.some((e) => e.includes('duplicate storageKey')));
});

test('cross-check requires classLevel on NCERT files', () => {
  const r = resources.find((x) => x.course === 'ncert');
  const { classLevel, ...noClass } = r;
  const errs = crossCheck({ courses, resources: [...resources.filter((x) => x !== r), noClass], alerts, questions });
  assert.ok(errs.some((e) => e.includes('need classLevel')));
});

test('schema rejects a bad checksum and a non-PDF key for a PDF', () => {
  assert.throws(() => resourceSchema.parse({ ...resources[0], checksum: 'md5:abc' }));
  const errs = crossCheck({ courses, resources: [{ ...resources[0], storageKey: 'a/b.pptx' }], alerts, questions });
  assert.ok(errs.some((e) => e.includes('type pdf but key ends .pptx')));
});

test('questions have exactly one answer within range and unique dates', () => {
  const dates = new Set();
  for (const q of questions) {
    assert.equal(q.options.length, 4);
    assert.ok(q.answer >= 0 && q.answer <= 3);
    assert.ok(!dates.has(q.date));
    dates.add(q.date);
  }
});
