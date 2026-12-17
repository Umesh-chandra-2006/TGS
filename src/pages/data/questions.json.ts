// Static JSON used by the question-of-the-day card and by the Worker (/api/qotd).
import type { APIRoute } from 'astro';
import { questions, courses } from '../../lib/catalog';

export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({
      courses: Object.fromEntries(courses.map((c) => [c.slug, c.title])),
      questions,
    }),
    { headers: { 'Content-Type': 'application/json' } },
  );
