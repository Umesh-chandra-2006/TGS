// Pure planning logic for scripts/import-folder.mjs: maps files found in a folder tree to
// manifest entries. No file system access here, so tests can drive it with in-memory files.
//
// Folder layout (names may be the slug or the title, any case, with or without "01 " numbering):
//   <course>/<subject>/<topic>/<file>      exam courses (topic folder optional)
//   ncert/<class>/<subject>/<file>          NCERT, class folder like "class-10", "Class 10", "10"
// A folder named Telugu, Hindi or English below those levels sets the language.
// A file name ending in "telugu" / "te" (or "hindi" / "hi") also sets it.
import { createHash } from 'node:crypto';
import { MAX_FILE_BYTES } from '../../src/lib/schema.mjs';

export const slugify = (s) =>
  String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** "01. Quantitative Aptitude" -> "Quantitative Aptitude" */
const stripNumbering = (s) => s.replace(/^\s*\d{1,3}\s*[.)_-]?\s+(?=\D)/, '').trim();
const key = (s) => slugify(stripNumbering(s));

const LANGS = { telugu: { name: 'Telugu', code: 'te' }, hindi: { name: 'Hindi', code: 'hi' }, english: { name: 'English', code: '' } };
const LANG_BY_CODE = { te: 'telugu', hi: 'hindi' };
const GENERIC = new Set(['notes', 'note', 'slides', 'slide', 'ppt', 'pptx', 'pdf', 'presentation', 'material', 'file']);
const IGNORED = /^(\.|~\$)|^(thumbs\.db|desktop\.ini)$/i;

export function detectType(name, buf) {
  const ext = name.toLowerCase().split('.').pop();
  if (!['pdf', 'ppt', 'pptx'].includes(ext)) return { error: `unsupported file type .${ext} (only PDF, PPT, PPTX)` };
  const head = buf.subarray(0, 8);
  const ok =
    ext === 'pdf' ? head.subarray(0, 5).toString('latin1') === '%PDF-'
    : ext === 'pptx' ? head[0] === 0x50 && head[1] === 0x4b
    : head.toString('hex') === 'd0cf11e0a1b11ae1';
  if (!ok) return { error: `content is not a real .${ext} file (renamed or damaged?)` };
  return { ext, type: ext === 'pdf' ? 'pdf' : 'ppt' };
}

/** Page count for PDFs, slide count for PPTX. Undefined when it cannot be read reliably. */
export function countPages(ext, buf) {
  const s = buf.toString('latin1');
  if (ext === 'pdf') {
    let max = 0;
    for (const m of s.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g))
      max = Math.max(max, Number(m[1] ?? m[2]));
    if (!max) max = (s.match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
    return max || undefined;
  }
  if (ext === 'pptx') {
    const slides = new Set([...s.matchAll(/ppt\/slides\/slide(\d+)\.xml/g)].map((m) => m[1]));
    return slides.size || undefined;
  }
  return undefined;
}

const titleCase = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const classFolder = (name) => {
  const m = /^(?:class|std|standard|grade)?\s*[-_ ]?\s*(\d{1,2})(?:th)?$/i.exec(name.trim());
  const n = m && Number(m[1]);
  return n >= 6 && n <= 12 ? n : null;
};

function matchCourse(courses, name) {
  const k = key(name);
  return courses.find((c) => [c.slug, c.title, c.fullTitle, c.short].some((v) => slugify(v) === k));
}
const matchByName = (list, name) => list.find((x) => x.slug === key(name) || slugify(x.title) === key(name));

/** Splits a file name into title words, language and a slug, dropping language markers. */
function parseFileName(name) {
  const stem = name.replace(/\.[^.]+$/, '');
  let words = stripNumbering(stem).split(/[\s_.\-()[\]]+/).filter(Boolean);
  let lang;
  words = words.filter((w, i) => {
    const l = w.toLowerCase();
    if (LANGS[l] && l !== 'english') return (lang = l), false;
    if (i === words.length - 1 && LANG_BY_CODE[l]) return (lang = LANG_BY_CODE[l]), false;
    return true;
  });
  // Title keeps the author's punctuation ("one-liners"), with " - " shown as ": " (site style).
  const title = stripNumbering(stem)
    .replace(/[\s_.\-(]+(telugu|hindi|te|hi)\)?\s*$/i, '')
    .replace(/(^|[\s_(])(telugu|hindi)\)?(?=$|[\s_)])/gi, ' ')
    .replace(/_+/g, ' ')
    .replace(/\s+[-–]\s+/g, ': ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:,.-]+|[\s:,.-]+$/g, '');
  return { words, lang, slug: slugify(words.join(' ')), title };
}

/**
 * @param {{
 *   files: { path: string, buf: Buffer }[],       // path relative to the import root, "/" separated
 *   courses: any[], resources: any[],
 *   options?: { addTopics?: boolean, language?: string, source?: string, licence?: string, today?: string }
 * }} input
 */
export function planImport({ files, courses, resources, options = {} }) {
  const o = {
    language: 'English', source: 'TGS original notes', licence: 'Free for personal study. Do not resell.',
    today: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()),
    ...options,
  };
  const byKey = new Map(resources.map((r) => [r.storageKey, r]));
  const byChecksum = new Map(resources.map((r) => [r.checksum, r]));
  const added = [], replaced = [], unchanged = [], skipped = [], ignored = [];
  const newTopics = []; // { course, subject, topic }
  const planned = new Map(); // storageKey -> file path, to catch two files mapping to one key
  const seenChecksums = new Map();

  for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    const parts = f.path.split('/').filter(Boolean);
    const name = parts.pop();
    if (IGNORED.test(name)) { ignored.push(f.path); continue; }
    const skip = (reason) => skipped.push({ path: f.path, reason });

    const t = detectType(name, f.buf);
    if (t.error) { skip(t.error); continue; }
    if (f.buf.length > MAX_FILE_BYTES) { skip(`larger than ${MAX_FILE_BYTES / 1048576} MB; compress it first`); continue; }
    if (f.buf.length === 0) { skip('empty file'); continue; }

    const course = parts.length ? matchCourse(courses, parts[0]) : undefined;
    if (!course) {
      skip(parts.length ? `unknown course folder "${parts[0]}" (use one of: ${courses.map((c) => c.slug).join(', ')})` : 'file is not inside a course folder');
      continue;
    }
    let rest = parts.slice(1);
    let classLevel, subject, topic, folderLang;

    if (course.group === 'ncert') {
      classLevel = rest.length ? classFolder(rest[0]) : null;
      if (!classLevel) { skip(`NCERT files go in a class folder (e.g. "class-10") then a subject folder`); continue; }
      subject = rest[1] && matchByName(course.subjects, rest[1]);
      if (!subject) {
        skip(rest[1] ? `unknown NCERT subject "${rest[1]}" (use one of: ${course.subjects.map((s) => s.slug).join(', ')})` : 'NCERT files need a subject folder inside the class folder');
        continue;
      }
      if (subject.classes && !subject.classes.includes(classLevel)) { skip(`${subject.title} is not listed for Class ${classLevel}`); continue; }
      rest = rest.slice(2);
    } else {
      subject = rest[0] && matchByName(course.subjects, rest[0]);
      if (!subject) {
        skip(rest[0] ? `unknown subject "${rest[0]}" in ${course.slug} (use one of: ${course.subjects.map((s) => s.slug).join(', ')})` : 'file needs a subject folder inside the course folder');
        continue;
      }
      rest = rest.slice(1);
      if (rest.length && !(LANGS[key(rest[0])] && !matchByName(subject.topics, rest[0]))) {
        topic = matchByName(subject.topics, rest[0]) ?? newTopics.find((n) => n.course === course.slug && n.subject === subject.slug && n.topic.slug === key(rest[0]))?.topic;
        if (!topic) {
          const slug = key(rest[0]);
          if (!o.addTopics || !slug) { skip(`unknown topic "${rest[0]}" in ${course.slug}/${subject.slug} (add it to the course file, or run with --add-topics)`); continue; }
          topic = { slug, title: titleCase(stripNumbering(rest[0]).replace(/\s+/g, ' ')), tags: [] };
          newTopics.push({ course: course.slug, subject: subject.slug, topic });
        }
        rest = rest.slice(1);
      }
    }
    if (rest.length && LANGS[key(rest[0])]) { folderLang = key(rest[0]); rest = rest.slice(1); }
    if (rest.length) { skip(`too many folder levels ("${rest.join('/')}")`); continue; }

    const fn = parseFileName(name);
    const lang = fn.lang ?? folderLang;
    const language = lang ? LANGS[lang].name : o.language;
    const langCode = lang ? LANGS[lang].code : '';
    const fallbackKind = t.type === 'pdf' ? 'notes' : 'slides';
    const prefix = topic?.slug ?? subject.slug;
    let kind = fn.slug.startsWith(prefix + '-') ? fn.slug.slice(prefix.length + 1) : fn.slug === prefix ? '' : fn.slug;
    if (!kind || GENERIC.has(kind)) kind = fallbackKind;
    if (kind.length > 50) kind = kind.slice(0, 50).replace(/-[^-]*$/, '');
    const base = `${prefix}-${kind}${langCode ? '-' + langCode : ''}`;
    const storageKey =
      course.group === 'ncert' ? `ncert/class-${classLevel}/${base}.${t.ext}` : `${course.slug}/${subject.slug}/${base}.${t.ext}`;
    const id = course.group === 'ncert' ? `ncert-${classLevel}-${base}` : `${course.slug}-${subject.slug}-${base}`;

    if (planned.has(storageKey)) { skip(`same name as ${planned.get(storageKey)} after cleaning; rename one of them`); continue; }
    const checksum = 'sha256:' + createHash('sha256').update(f.buf).digest('hex');
    if (seenChecksums.has(checksum)) { skip(`identical to ${seenChecksums.get(checksum)}`); continue; }

    const existing = byKey.get(storageKey);
    if (existing && existing.checksum === checksum) {
      planned.set(storageKey, f.path); seenChecksums.set(checksum, f.path);
      unchanged.push({ path: f.path, id: existing.id });
      continue;
    }
    const twin = byChecksum.get(checksum);
    if (twin && twin.storageKey !== storageKey) { skip(`already published as ${twin.id}`); continue; }
    planned.set(storageKey, f.path); seenChecksums.set(checksum, f.path);

    const pages = countPages(t.ext, f.buf);
    const facts = { sizeBytes: f.buf.length, checksum, updated: o.today, ...(pages ? { pages } : {}) };
    if (existing) {
      // Same file name in the same folder: a new version. Keep the team's title and description.
      const entry = { ...existing, ...facts };
      if (!pages) delete entry.pages;
      replaced.push({ path: f.path, entry, buf: f.buf });
      continue;
    }
    const context = topic?.title ?? subject.title;
    const words = fn.title || fn.words.join(' ').trim();
    const generic = !fn.slug || GENERIC.has(fn.slug) || fn.slug === prefix || /^\d+$/.test(fn.slug);
    let title = generic
      ? `${context}${classLevel ? ` (Class ${classLevel})` : ''}: ${t.type === 'pdf' ? 'notes' : 'slides'}`
      : titleCase(words);
    if (title.length < 3) title = `${context}: ${title}`;
    if (title.length > 120) title = title.slice(0, 117).replace(/\s+\S*$/, '') + '...';
    const entry = {
      id, course: course.slug, subject: subject.slug, ...(topic ? { topic: topic.slug } : {}),
      ...(classLevel ? { classLevel } : {}), title, type: t.type, storageKey, ...facts,
      language, source: o.source, licence: o.licence,
    };
    added.push({ path: f.path, entry, buf: f.buf });
  }
  return { added, replaced, unchanged, skipped, ignored, newTopics };
}

/** Applies a plan to in-memory content. Returns new course objects (by slug) and the new manifest. */
export function applyPlan(plan, courses, resources) {
  const changedCourses = new Map();
  for (const { course, subject, topic } of plan.newTopics) {
    const c = changedCourses.get(course) ?? structuredClone(courses.find((x) => x.slug === course));
    c.subjects.find((s) => s.slug === subject).topics.push(topic);
    changedCourses.set(course, c);
  }
  const byId = new Map(plan.replaced.map((r) => [r.entry.id, r.entry]));
  const manifest = resources.map((r) => byId.get(r.id) ?? r).concat(plan.added.map((a) => a.entry));
  return { changedCourses, manifest };
}

/** Serialises a course file in the repository's house style (short objects and lists on one line). */
export function formatCourse(value) {
  const simple = (v) => v === null || typeof v !== 'object';
  const flat = (v) => Array.isArray(v) ? v.every(simple) : Object.values(v).every((x) => simple(x) || (Array.isArray(x) && x.every(simple)));
  const inline = (v) => Array.isArray(v)
    ? `[${v.map((x) => JSON.stringify(x)).join(', ')}]`
    : `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${simple(x) ? JSON.stringify(x) : inline(x)}`).join(', ')} }`;
  const fmt = (v, pad) => {
    if (simple(v)) return JSON.stringify(v);
    if (flat(v) && !(pad === '' && !Array.isArray(v))) return inline(v);
    const inner = pad + '  ';
    return Array.isArray(v)
      ? `[\n${v.map((x) => inner + fmt(x, inner)).join(',\n')}\n${pad}]`
      : `{\n${Object.entries(v).map(([k, x]) => `${inner}${JSON.stringify(k)}: ${fmt(x, inner)}`).join(',\n')}\n${pad}}`;
  };
  return fmt(value, '') + '\n';
}
