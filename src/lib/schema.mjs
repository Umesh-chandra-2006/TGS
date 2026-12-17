// Content schema shared by the Astro build and scripts/validate-content.mjs.
// Plain JS so Node scripts can import it without a TypeScript step.
import { z } from 'zod';

const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use lowercase letters, digits and single hyphens');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD');

export const ACCENTS = ['indigo', 'teal', 'sky', 'rose', 'violet', 'amber', 'green'];

export const topicSchema = z.object({
  slug,
  title: z.string().min(2),
  tags: z.array(z.string()).default([]),
});

export const subjectSchema = z.object({
  slug,
  title: z.string().min(2),
  order: z.number().int(),
  /** NCERT only: the classes this subject is taught in. */
  classes: z.array(z.number().int().min(6).max(12)).optional(),
  topics: z.array(topicSchema).default([]),
});

export const courseSchema = z.object({
  slug,
  /** Short badge text, at most 5 characters. */
  short: z.string().min(1).max(5),
  title: z.string().min(2),
  fullTitle: z.string().min(2),
  group: z.enum(['exam', 'ncert']),
  order: z.number().int(),
  summary: z.string().min(10).max(200),
  exams: z.array(z.string()).default([]),
  accent: z.enum(ACCENTS),
  subjects: z.array(subjectSchema).min(1),
});

export const FILE_TYPES = ['pdf', 'ppt'];
/** Largest file the content check accepts (bytes). Large scans should be compressed first. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export const resourceSchema = z.object({
  id: slug,
  course: slug,
  subject: slug,
  topic: slug.optional(),
  /** NCERT only: class 6 to 12. */
  classLevel: z.number().int().min(6).max(12).optional(),
  title: z.string().min(3).max(120),
  description: z.string().max(240).optional(),
  type: z.enum(FILE_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
  pages: z.number().int().positive().optional(),
  storageKey: z
    .string()
    .regex(/^[a-z0-9][a-z0-9/_.-]*\.(pdf|pptx?)$/, 'lowercase path ending in .pdf, .ppt or .pptx'),
  updated: isoDate,
  checksum: z.string().regex(/^sha256:[a-f0-9]{64}$/, 'sha256:<64 hex chars>'),
  language: z.string().default('English'),
  source: z.string().min(2),
  licence: z.string().min(2),
});

export const alertSchema = z.object({
  id: slug,
  date: isoDate,
  title: z.string().min(5).max(160),
  summary: z.string().max(400).optional(),
  link: z.string().url().optional(),
  category: z.enum(['exam-alert', 'current-affairs']),
  courses: z.array(slug).default([]),
  tags: z.array(z.string()).default([]),
});

export const questionSchema = z.object({
  id: slug,
  date: isoDate,
  course: slug.optional(),
  subject: z.string().optional(),
  stem: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  answer: z.number().int().min(0).max(3),
  explanation: z.string().min(5),
});

/** Marketing banner shown at the top of pages between two dates. */
export const promoSchema = z.object({
  id: slug,
  text: z.string().min(5).max(140),
  /** Internal path ("/courses/ssc/") or full https URL. */
  link: z.string().regex(/^(\/|https:\/\/)/, 'start with / or https://').optional(),
  cta: z.string().min(2).max(30).optional(),
  start: isoDate,
  end: isoDate,
  /** Empty = every page; otherwise only that course's pages. */
  courses: z.array(slug).default([]),
  tone: z.enum(['brand', 'saffron', 'course']).default('brand'),
});

/** Upcoming exam for the countdown cards. */
export const examSchema = z.object({
  id: slug,
  name: z.string().min(3).max(80),
  course: slug,
  date: isoDate,
  /** true when the date is expected, not yet officially notified. */
  tentative: z.boolean().default(false),
  link: z.string().url().optional(),
});

export const coursesFileSchema = z.array(courseSchema);
export const resourcesFileSchema = z.array(resourceSchema);
export const alertsFileSchema = z.array(alertSchema);
export const questionsFileSchema = z.array(questionSchema);
export const promosFileSchema = z.array(promoSchema);
export const examsFileSchema = z.array(examSchema);

/**
 * Cross-checks that the schema alone cannot express. Returns a list of error strings.
 * @param {{courses: any[], resources: any[], alerts: any[], questions: any[]}} data
 */
export function crossCheck({ courses, resources, alerts, questions, promos = [], exams = [] }) {
  const errors = [];
  const dup = (list, key, label) => {
    const seen = new Set();
    for (const item of list) {
      if (seen.has(item[key])) errors.push(`${label}: duplicate ${key} "${item[key]}"`);
      seen.add(item[key]);
    }
  };
  dup(courses, 'slug', 'courses');
  dup(resources, 'id', 'resources');
  dup(resources, 'storageKey', 'resources');
  dup(alerts, 'id', 'alerts');
  dup(questions, 'id', 'questions');
  dup(questions, 'date', 'questions');

  const courseMap = new Map(courses.map((c) => [c.slug, c]));
  for (const c of courses) dup(c.subjects, 'slug', `course ${c.slug} subjects`);

  for (const r of resources) {
    const c = courseMap.get(r.course);
    if (!c) {
      errors.push(`resource ${r.id}: unknown course "${r.course}"`);
      continue;
    }
    const s = c.subjects.find((x) => x.slug === r.subject);
    if (!s) {
      errors.push(`resource ${r.id}: unknown subject "${r.subject}" in course ${r.course}`);
      continue;
    }
    if (r.topic && !s.topics.some((t) => t.slug === r.topic))
      errors.push(`resource ${r.id}: unknown topic "${r.topic}" in ${r.course}/${r.subject}`);
    if (c.group === 'ncert') {
      if (!r.classLevel) errors.push(`resource ${r.id}: NCERT resources need classLevel`);
      else if (s.classes && !s.classes.includes(r.classLevel))
        errors.push(`resource ${r.id}: ${s.title} is not taught in Class ${r.classLevel}`);
    } else if (r.classLevel) {
      errors.push(`resource ${r.id}: classLevel is only for NCERT resources`);
    }
    const ext = r.storageKey.split('.').pop();
    if (r.type === 'pdf' && ext !== 'pdf') errors.push(`resource ${r.id}: type pdf but key ends .${ext}`);
    if (r.type === 'ppt' && !['ppt', 'pptx'].includes(ext))
      errors.push(`resource ${r.id}: type ppt but key ends .${ext}`);
  }
  for (const a of alerts)
    for (const cs of a.courses)
      if (!courseMap.has(cs)) errors.push(`alert ${a.id}: unknown course "${cs}"`);
  for (const q of questions)
    if (q.course && !courseMap.has(q.course)) errors.push(`question ${q.id}: unknown course "${q.course}"`);
  dup(promos, 'id', 'promos');
  for (const p of promos) {
    if (p.end < p.start) errors.push(`promo ${p.id}: end ${p.end} is before start ${p.start}`);
    for (const cs of p.courses) if (!courseMap.has(cs)) errors.push(`promo ${p.id}: unknown course "${cs}"`);
  }
  dup(exams, 'id', 'exams');
  for (const x of exams) if (!courseMap.has(x.course)) errors.push(`exam ${x.id}: unknown course "${x.course}"`);
  return errors;
}
