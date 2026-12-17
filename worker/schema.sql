-- TGS analytics: aggregate counts only. No row holds an IP address, a user agent, a cookie or
-- any identifier; every table is "how many, per day". Apply with:
--   npx wrangler d1 execute tgs-analytics --remote --file=schema.sql

-- Page views per page per day. "entries" = visits that started on this page (landing page).
CREATE TABLE IF NOT EXISTS pageviews (
  day TEXT NOT NULL, path TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0, entries INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path)
);

-- Counted actions. kind: visitor, open, download, mentor, share, install, qotd, promo, outbound,
-- imp (element shown on screen), iclick (that element clicked). target: resource id, element id...
CREATE TABLE IF NOT EXISTS events (
  day TEXT NOT NULL, kind TEXT NOT NULL, target TEXT NOT NULL DEFAULT '',
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, kind, target)
);

-- Where visits came from (referrer site or UTM tags), counted once per visit.
CREATE TABLE IF NOT EXISTS sources (
  day TEXT NOT NULL, source TEXT NOT NULL, medium TEXT NOT NULL, campaign TEXT NOT NULL DEFAULT '',
  visits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, source, medium, campaign)
);

-- Coarse audience breakdowns per visit. dim: country, device, lang, theme.
CREATE TABLE IF NOT EXISTS audience (
  day TEXT NOT NULL, dim TEXT NOT NULL, value TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, dim, value)
);

-- What students typed into site search (cleaned; e-mails and phone-like numbers dropped).
CREATE TABLE IF NOT EXISTS searches (
  day TEXT NOT NULL, query TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0, zero INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, query)
);

-- Core Web Vitals from real visits, bucketed by Google's thresholds.
CREATE TABLE IF NOT EXISTS vitals (
  day TEXT NOT NULL, path TEXT NOT NULL, metric TEXT NOT NULL,
  good INTEGER NOT NULL DEFAULT 0, ni INTEGER NOT NULL DEFAULT 0, poor INTEGER NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0, n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, path, metric)
);

-- Google Search Console, synced daily by the Worker's cron trigger.
CREATE TABLE IF NOT EXISTS gsc_daily (
  day TEXT PRIMARY KEY, clicks INTEGER NOT NULL, impressions INTEGER NOT NULL, position REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS gsc_rows (
  day TEXT NOT NULL, query TEXT NOT NULL, page TEXT NOT NULL,
  clicks INTEGER NOT NULL, impressions INTEGER NOT NULL, position REAL NOT NULL,
  PRIMARY KEY (day, query, page)
);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
