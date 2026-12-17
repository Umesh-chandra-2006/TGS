// Compact index of every file. Used by search as a fallback when the Pagefind index is not
// available (local dev), and handy for integrations.
import type { APIRoute } from 'astro';
import { resources, subjectOf, fileUrl } from '../../lib/catalog';

export const GET: APIRoute = () =>
  new Response(
    JSON.stringify(
      resources.map((r) => {
        const { course, subject, topic } = subjectOf(r);
        return {
          id: r.id,
          title: r.title,
          type: r.type,
          course: course.title,
          path: [course.title, r.classLevel ? `Class ${r.classLevel}` : null, subject.title, topic?.title].filter(Boolean).join(' › '),
          tags: topic?.tags ?? [],
          language: r.language,
          updated: r.updated,
          url: `/notes/${r.id}/`,
          file: fileUrl(r),
        };
      }),
    ),
    { headers: { 'Content-Type': 'application/json' } },
  );
