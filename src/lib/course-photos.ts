// Course photos: drop `src/assets/courses/<course-slug>.jpg` (or .jpeg, .png, .webp) and add its
// credit to `credits.json` next to it. Astro turns each photo into responsive WebP at build time.
// A course without a photo falls back to its line drawing in `public/art/<slug>.svg`.
import type { ImageMetadata } from 'astro';
import creditsRaw from '../assets/courses/credits.json';

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/courses/*.{jpg,jpeg,png,webp}', { eager: true });

export interface PhotoCredit {
  title: string;
  author: string;
  licence: string;
  licenceUrl: string;
  source: string;
  changes?: string;
}

export const photoCredits = creditsRaw as Record<string, PhotoCredit>;

const bySlug = new Map<string, ImageMetadata>();
for (const [file, mod] of Object.entries(files)) {
  const slug = file.split('/').pop()!.replace(/\.[^.]+$/, '');
  bySlug.set(slug, mod.default);
}

/** The course's photo, or undefined when it has none (use the line drawing). */
export function coursePhoto(slug: string): ImageMetadata | undefined {
  return bySlug.get(slug);
}

/** Courses that have a photo, in the order given, with their credit (for the About page). */
export function creditedPhotos(slugs: string[]) {
  return slugs.filter((s) => bySlug.has(s) && photoCredits[s]).map((s) => ({ slug: s, ...photoCredits[s] }));
}
