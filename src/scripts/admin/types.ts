// Shape of GET /api/admin/summary (worker/src/admin.js) and of the build-time data the admin
// page embeds (src/pages/admin/index.astro).

export type Totals = {
  views: number; visits: number; visitors: number; opens: number; downloads: number;
  mentor: number; shares: number; searches: number; impressions: number; impClicks: number;
};
export type GscRow = { clicks: number; impressions: number; position: number };

export type Summary = {
  range: { from: string; to: string; prevFrom: string; prevTo: string; days: number };
  generated: string;
  demo: boolean;
  totals: Totals;
  prev: Totals;
  daily: { day: string; views: number; visits: number; visitors: number }[];
  pages: { path: string; views: number; entries: number }[];
  files: { id: string; opens: number; downloads: number }[];
  sources: { source: string; medium: string; visits: number }[];
  campaigns: { source: string; medium: string; campaign: string; visits: number }[];
  audience: Record<string, { value: string; n: number }[]>;
  searches: { query: string; n: number; zero: number }[];
  impressions: { target: string; imp: number; clicks: number }[];
  actions: { kind: string; target: string; n: number }[];
  vitals: {
    metrics: { metric: string; good: number; ni: number; poor: number; avg: number }[];
    pages: { path: string; metric: string; good: number; ni: number; poor: number; avg: number; n: number }[];
  };
  gsc: {
    configured: boolean; lastSync: string | null; lastError: string | null;
    daily: ({ day: string } & GscRow)[];
    totals: Partial<GscRow>; prev: Partial<GscRow>;
    queries: ({ query: string } & GscRow)[];
    pages: ({ page: string } & GscRow)[];
    opportunities: ({ query: string; page: string } & GscRow)[];
  };
};

export type SiteData = {
  site: string;
  apiBase: string;
  today: string;
  resources: Record<string, { t: string; c: string; s: string; ty: string; u: string }>;
  courses: { slug: string; title: string; accent: string }[];
  pages: { path: string; label: string }[];
  promos: { id: string; text: string; start: string; end: string; courses: string[] }[];
  exams: { id: string; name: string; course: string; date: string; tentative: boolean }[];
  health: {
    emptyTopics: { course: string; subject: string; topic: string }[];
    emptySubjects: { course: string; subject: string }[];
    stale: { id: string; title: string; updated: string }[];
    questionsUntil: string | null;
    lastAlert: string | null;
    counts: { courses: number; resources: number; alerts: number; questions: number };
  };
  config: {
    social: Record<string, boolean>;
    verification: { google: boolean; bing: boolean };
    indexNow: boolean;
    whatsappMentor: boolean;
    cfAnalytics: boolean;
  };
};

export type SeoAudit = {
  generated: string; site: string; score: number; pages: number; indexable: number; errors: number; warnings: number;
  structuredData: string[];
  siteIssues: { level: 'error' | 'warning'; code: string; message: string; paths?: string[] }[];
  issues: { path: string; title?: string; issues: { level: 'error' | 'warning'; code: string; message: string }[] }[];
};
