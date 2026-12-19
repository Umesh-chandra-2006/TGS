// On-page SEO audit of built HTML. Pure functions over strings, so tests can feed them pages.
// Used by scripts/seo-audit.mjs (after `astro build`), whose report the admin panel shows.

const decode = (s) =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'");

// A bare attribute (`<img alt>`, as Astro writes an empty alt) counts as present with value ''.
const attr = (tag, name) => {
  const m = new RegExp(`\\s${name}(?:=(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+)))?(?=[\\s/>])`, 'i').exec(tag);
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? '') : undefined;
};

const metaContent = (html, key, val) => {
  for (const m of html.matchAll(/<meta\s[^>]*>/gi)) if (attr(m[0], key)?.toLowerCase() === val) return attr(m[0], 'content');
  return undefined;
};

/** Facts about one page that the rules (and the admin panel) need. */
export function inspect(html) {
  const head = html.split(/<\/head>/i)[0];
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1];
  const canonicalTag = /<link\s[^>]*rel=["']canonical["'][^>]*>/i.exec(head)?.[0];
  const robots = metaContent(head, 'name', 'robots') ?? '';
  const body = html.slice(html.search(/<body/i));
  const main = /<main[\s\S]*<\/main>/i.exec(body)?.[0] ?? body;
  const text = main.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  const imgs = [...body.matchAll(/<img\s[^>]*>/gi)].map((m) => m[0]);
  const ld = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  return {
    title: title === undefined ? undefined : decode(title.trim()),
    description: metaContent(head, 'name', 'description'),
    canonical: canonicalTag ? attr(canonicalTag, 'href') : undefined,
    noindex: /noindex/i.test(robots),
    lang: /<html[^>]*\slang=["']([^"']+)/i.exec(html)?.[1],
    h1: (main.match(/<h1[\s>]/gi) ?? []).length,
    ogImage: metaContent(head, 'property', 'og:image'),
    ogTitle: metaContent(head, 'property', 'og:title'),
    imgsWithoutAlt: imgs.filter((t) => attr(t, 'alt') === undefined).length,
    words: text.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length,
    jsonLd: ld.map((s) => {
      try {
        const v = JSON.parse(s);
        return { ok: true, types: [v].flat().flatMap((x) => x['@type'] ?? []) };
      } catch (e) {
        return { ok: false, error: String(e.message) };
      }
    }),
  };
}

/**
 * Rules for one page. Each issue: { level: 'error' | 'warning', code, message }.
 * Errors fail `npm run check:seo`; warnings are advice shown in the admin panel.
 */
export function rules(page, { path, site }) {
  const out = [];
  const add = (level, code, message) => out.push({ level, code, message });
  if (!page.title) add('error', 'title-missing', 'No <title>.');
  else {
    if (page.title.length > 70) add('warning', 'title-long', `Title is ${page.title.length} characters; Google shows about 60.`);
    if (page.title.length < 15) add('warning', 'title-short', `Title is only ${page.title.length} characters.`);
  }
  if (page.noindex) return out; // the rest only matters for pages that should be found
  if (!page.description) add('error', 'description-missing', 'No meta description.');
  else {
    if (page.description.length > 170) add('warning', 'description-long', `Description is ${page.description.length} characters; about 155 show.`);
    if (page.description.length < 50) add('warning', 'description-short', `Description is only ${page.description.length} characters.`);
  }
  if (!page.canonical) add('error', 'canonical-missing', 'No canonical link.');
  else if (site && page.canonical !== new URL(path, site).href) add('error', 'canonical-mismatch', `Canonical points to ${page.canonical}.`);
  if (page.h1 === 0) add('error', 'h1-missing', 'No <h1> heading.');
  if (page.h1 > 1) add('warning', 'h1-multiple', `${page.h1} <h1> headings.`);
  if (!page.lang) add('error', 'lang-missing', 'No lang attribute on <html>.');
  if (!page.ogImage) add('warning', 'og-image-missing', 'No og:image, so shared links show no picture.');
  if (page.imgsWithoutAlt) add('error', 'img-alt-missing', `${page.imgsWithoutAlt} image(s) without alt text.`);
  for (const ld of page.jsonLd) if (!ld.ok) add('error', 'jsonld-invalid', `Structured data does not parse: ${ld.error}`);
  if (page.words < 60) add('warning', 'thin-content', `Only about ${page.words} words of text in the main content.`);
  return out;
}

/** Whole-site checks: duplicates, sitemap coverage. */
export function siteRules(pages, sitemapPaths) {
  const out = [];
  const dupes = (key, code, label) => {
    const seen = new Map();
    for (const p of pages) if (!p.noindex && p[key]) seen.set(p[key], [...(seen.get(p[key]) ?? []), p.path]);
    for (const [value, paths] of seen)
      if (paths.length > 1) out.push({ level: 'warning', code, message: `${paths.length} pages share the ${label} "${value.slice(0, 80)}"`, paths: paths.slice(0, 10) });
  };
  dupes('title', 'title-duplicate', 'title');
  dupes('description', 'description-duplicate', 'description');
  if (sitemapPaths) {
    const inMap = new Set(sitemapPaths);
    const missing = pages.filter((p) => !p.noindex && p.path !== '/404.html' && !inMap.has(p.path)).map((p) => p.path);
    if (missing.length) out.push({ level: 'warning', code: 'sitemap-missing', message: `${missing.length} indexable page(s) are not in the sitemap`, paths: missing.slice(0, 20) });
    const indexed = new Set(pages.filter((p) => !p.noindex).map((p) => p.path));
    const extra = sitemapPaths.filter((p) => !indexed.has(p));
    if (extra.length) out.push({ level: 'error', code: 'sitemap-stale', message: `${extra.length} sitemap URL(s) have no indexable page`, paths: extra.slice(0, 20) });
  }
  return out;
}

/** 0 to 100: share of indexable pages with no errors, minus a little per warning type. */
export function score(pages) {
  const idx = pages.filter((p) => !p.noindex);
  if (!idx.length) return 100;
  const clean = idx.filter((p) => !p.issues.some((i) => i.level === 'error')).length;
  const warnTypes = new Set(idx.flatMap((p) => p.issues.filter((i) => i.level === 'warning').map((i) => i.code))).size;
  return Math.max(0, Math.round((clean / idx.length) * 100 - warnTypes * 2));
}
