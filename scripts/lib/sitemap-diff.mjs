// Which sitemap URLs are new or have a newer <lastmod> than before (for IndexNow pings).

export function parseSitemap(xml) {
  const map = new Map();
  for (const m of (xml ?? '').matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = /<loc>([^<]+)<\/loc>/.exec(m[1])?.[1]?.trim();
    if (loc) map.set(loc, /<lastmod>([^<]+)<\/lastmod>/.exec(m[1])?.[1]?.trim() ?? '');
  }
  return map;
}

export function changedUrls(beforeXml, afterXml) {
  const before = parseSitemap(beforeXml);
  const after = parseSitemap(afterXml);
  // No usable "before" (first deploy, or the live site was down): submit nothing rather than
  // every page, which search engines may treat as spam.
  if (!before.size) return [];
  const out = [];
  for (const [loc, mod] of after) if (!before.has(loc) || (mod && mod > (before.get(loc) ?? ''))) out.push(loc);
  return out;
}
