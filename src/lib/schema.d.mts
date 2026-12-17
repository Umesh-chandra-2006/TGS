import type { z } from 'zod';

export const ACCENTS: readonly string[];
export const FILE_TYPES: readonly string[];
export const MAX_FILE_BYTES: number;

declare const topic: z.ZodObject<{
  slug: z.ZodString;
  title: z.ZodString;
  tags: z.ZodDefault<z.ZodArray<z.ZodString>>;
}>;
declare const subject: z.ZodObject<{
  slug: z.ZodString;
  title: z.ZodString;
  order: z.ZodNumber;
  classes: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
  topics: z.ZodDefault<z.ZodArray<typeof topic>>;
}>;
declare const course: z.ZodObject<{
  slug: z.ZodString;
  short: z.ZodString;
  title: z.ZodString;
  fullTitle: z.ZodString;
  group: z.ZodEnum<{ exam: 'exam'; ncert: 'ncert' }>;
  order: z.ZodNumber;
  summary: z.ZodString;
  exams: z.ZodDefault<z.ZodArray<z.ZodString>>;
  accent: z.ZodEnum<{
    indigo: 'indigo'; teal: 'teal'; sky: 'sky'; rose: 'rose'; violet: 'violet'; amber: 'amber'; green: 'green';
  }>;
  subjects: z.ZodArray<typeof subject>;
}>;
declare const resource: z.ZodObject<{
  id: z.ZodString;
  course: z.ZodString;
  subject: z.ZodString;
  topic: z.ZodOptional<z.ZodString>;
  classLevel: z.ZodOptional<z.ZodNumber>;
  title: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  type: z.ZodEnum<{ pdf: 'pdf'; ppt: 'ppt' }>;
  sizeBytes: z.ZodNumber;
  pages: z.ZodOptional<z.ZodNumber>;
  storageKey: z.ZodString;
  updated: z.ZodString;
  checksum: z.ZodString;
  language: z.ZodDefault<z.ZodString>;
  source: z.ZodString;
  licence: z.ZodString;
}>;
declare const alert: z.ZodObject<{
  id: z.ZodString;
  date: z.ZodString;
  title: z.ZodString;
  summary: z.ZodOptional<z.ZodString>;
  link: z.ZodOptional<z.ZodString>;
  category: z.ZodEnum<{ 'exam-alert': 'exam-alert'; 'current-affairs': 'current-affairs' }>;
  courses: z.ZodDefault<z.ZodArray<z.ZodString>>;
  tags: z.ZodDefault<z.ZodArray<z.ZodString>>;
}>;
declare const question: z.ZodObject<{
  id: z.ZodString;
  date: z.ZodString;
  course: z.ZodOptional<z.ZodString>;
  subject: z.ZodOptional<z.ZodString>;
  stem: z.ZodString;
  options: z.ZodArray<z.ZodString>;
  answer: z.ZodNumber;
  explanation: z.ZodString;
}>;
declare const promo: z.ZodObject<{
  id: z.ZodString;
  text: z.ZodString;
  link: z.ZodOptional<z.ZodString>;
  cta: z.ZodOptional<z.ZodString>;
  start: z.ZodString;
  end: z.ZodString;
  courses: z.ZodDefault<z.ZodArray<z.ZodString>>;
  tone: z.ZodDefault<z.ZodEnum<{ brand: 'brand'; saffron: 'saffron'; course: 'course' }>>;
}>;
declare const exam: z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  course: z.ZodString;
  date: z.ZodString;
  tentative: z.ZodDefault<z.ZodBoolean>;
  link: z.ZodOptional<z.ZodString>;
}>;

export const topicSchema: typeof topic;
export const subjectSchema: typeof subject;
export const courseSchema: typeof course;
export const resourceSchema: typeof resource;
export const alertSchema: typeof alert;
export const questionSchema: typeof question;
export const coursesFileSchema: z.ZodArray<typeof course>;
export const resourcesFileSchema: z.ZodArray<typeof resource>;
export const alertsFileSchema: z.ZodArray<typeof alert>;
export const questionsFileSchema: z.ZodArray<typeof question>;
export const promoSchema: typeof promo;
export const examSchema: typeof exam;
export const promosFileSchema: z.ZodArray<typeof promo>;
export const examsFileSchema: z.ZodArray<typeof exam>;
export function crossCheck(data: {
  courses: z.infer<typeof course>[];
  resources: z.infer<typeof resource>[];
  alerts: z.infer<typeof alert>[];
  questions: z.infer<typeof question>[];
  promos?: z.infer<typeof promo>[];
  exams?: z.infer<typeof exam>[];
}): string[];
