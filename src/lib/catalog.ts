// Build-time access to the content catalogue. Every page reads from here.
import type { z } from 'zod';
import {
  coursesFileSchema,
  resourcesFileSchema,
  alertsFileSchema,
  questionsFileSchema,
  promosFileSchema,
  examsFileSchema,
  crossCheck,
  type courseSchema,
  type subjectSchema,
  type topicSchema,
  type resourceSchema,
  type alertSchema,
  type questionSchema,
  type promoSchema,
  type examSchema,
} from './schema.mjs';
import resourcesRaw from '../content/resources.json';
import alertsRaw from '../content/alerts.json';
import questionsRaw from '../content/questions.json';
import promosRaw from '../content/promos.json';
import examsRaw from '../content/exams.json';
import { site } from '../config/site';

export type Course = z.infer<typeof courseSchema>;
export type Subject = z.infer<typeof subjectSchema>;
export type Topic = z.infer<typeof topicSchema>;
export type Resource = z.infer<typeof resourceSchema>;
export type Alert = z.infer<typeof alertSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Promo = z.infer<typeof promoSchema>;
export type Exam = z.infer<typeof examSchema>;

const courseModules = import.meta.glob<{ default: unknown }>('../content/courses/*.json', { eager: true });

export const courses: Course[] = coursesFileSchema
  .parse(Object.values(courseModules).map((m) => m.default))
  .sort((a, b) => a.order - b.order);
export const resources: Resource[] = resourcesFileSchema.parse(resourcesRaw);
export const alerts: Alert[] = alertsFileSchema.parse(alertsRaw).sort((a, b) => b.date.localeCompare(a.date));
export const questions: Question[] = questionsFileSchema
  .parse(questionsRaw)
  .sort((a, b) => a.date.localeCompare(b.date));

/** Marketing banners; which one shows is decided per page in the browser (dates move). */
export const promos: Promo[] = promosFileSchema.parse(promosRaw);
/** Upcoming exams for the countdown cards, soonest first. */
export const exams: Exam[] = examsFileSchema.parse(examsRaw).sort((a, b) => a.date.localeCompare(b.date));

{
  const problems = crossCheck({ courses, resources, alerts, questions, promos, exams });
  if (problems.length) throw new Error('Content errors:\n' + problems.join('\n'));
}

for (const c of courses) {
  c.subjects.sort((a, b) => a.order - b.order);
}

export const examCourses = courses.filter((c) => c.group === 'exam');
export const ncert = courses.find((c) => c.group === 'ncert');

export function getCourse(slug: string) {
  return courses.find((c) => c.slug === slug);
}

export function resourcesFor(course: string, subject?: string, topic?: string) {
  return resources
    .filter((r) => r.course === course && (!subject || r.subject === subject) && (!topic || r.topic === topic))
    .sort(byTitle);
}

const byTitle = (a: Resource, b: Resource) => a.title.localeCompare(b.title, 'en', { numeric: true });

export function latestResources(n: number) {
  return [...resources].sort((a, b) => b.updated.localeCompare(a.updated) || byTitle(a, b)).slice(0, n);
}

export function countFor(course: string, subject?: string) {
  return resources.filter((r) => r.course === course && (!subject || r.subject === subject)).length;
}

/** NCERT class bands as used on the course page. */
export const classBands = [
  { id: '6-8', label: 'Classes 6 to 8', classes: [6, 7, 8] },
  { id: '9-10', label: 'Classes 9 and 10', classes: [9, 10] },
  { id: '11-12', label: 'Classes 11 and 12', classes: [11, 12] },
] as const;

export function fileUrl(r: Resource) {
  return `${site.filesBaseUrl}/${r.storageKey}`;
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export function formatDate(iso: string) {
  return dateFmt.format(new Date(iso + 'T00:00:00Z'));
}

export function subjectOf(r: Resource) {
  const c = getCourse(r.course)!;
  const s = c.subjects.find((x) => x.slug === r.subject)!;
  const t = r.topic ? s.topics.find((x) => x.slug === r.topic) : undefined;
  return { course: c, subject: s, topic: t };
}

/** WhatsApp click-to-chat link with a prefilled message (F6). */
export function whatsappLink(context?: string) {
  if (!site.whatsappNumber) return '';
  const text = context
    ? `Hello TGS mentor, I am preparing for ${context}. I have a doubt:`
    : 'Hello TGS mentor, I have a doubt about my exam preparation:';
  return `https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(text)}`;
}

export const totals = {
  courses: courses.length,
  resources: resources.length,
  pdf: resources.filter((r) => r.type === 'pdf').length,
  ppt: resources.filter((r) => r.type === 'ppt').length,
};
