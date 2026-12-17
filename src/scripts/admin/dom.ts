// Small DOM helpers for the admin panel. All text goes in through textContent, never innerHTML:
// search terms and referrers in the data are typed by strangers.

type Child = Node | string | number | null | undefined | false | Child[];
type Attrs = Record<string, string | number | boolean | null | undefined | ((e: Event) => void)>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}

export function append(el: Element, children: Child[]) {
  for (const c of children.flat(Infinity as 1) as Child[]) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

const SVG = 'http://www.w3.org/2000/svg';
export function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number | undefined> = {}): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) el.setAttribute(k, String(v));
  return el;
}

/** Inline icon from the page's <template id="icons"> sprite (same set as the site). */
export function icon(name: string, size = 18) {
  const tpl = document.getElementById(`i-${name}`) as HTMLTemplateElement | null;
  const svg = tpl?.content.firstElementChild?.cloneNode(true) as SVGElement | undefined;
  if (!svg) return document.createTextNode('');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  return svg;
}

const nf = new Intl.NumberFormat('en-IN');
const cf = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
export const num = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '–' : nf.format(Math.round(n)));
export const compact = (n: number) => (Math.abs(n) >= 10000 ? cf.format(n) : nf.format(Math.round(n)));
export const pct = (n: number | null | undefined, digits = 1) =>
  n === null || n === undefined || !Number.isFinite(n) ? '–' : `${(n * 100).toFixed(digits).replace(/\.0+$/, '')}%`;
export const dayLabel = (d: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Intl.DateTimeFormat('en-IN', { ...opts, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));

/** Relative change, or null when there is no base to compare with. */
export const delta = (cur: number, prev: number) => (prev > 0 ? (cur - prev) / prev : null);

// ---- Tooltip (one shared element) ---------------------------------------------------------
let tip: HTMLDivElement | null = null;
export function showTip(x: number, y: number, rows: (string | [color: string, label: string, value: string])[]) {
  tip ??= document.body.appendChild(h('div', { class: 'tip', role: 'tooltip' }));
  tip.replaceChildren(
    ...rows.map((r, i) =>
      typeof r === 'string'
        ? h('div', { class: i === 0 ? 'tip-h' : 'tip-r' }, r)
        : h('div', { class: 'tip-r' }, h('span', { class: 'sw', style: `background:${r[0]}` }), h('span', { class: 'tip-l' }, r[1]), h('b', {}, r[2])),
    ),
  );
  tip.hidden = false;
  const w = tip.offsetWidth;
  const hgt = tip.offsetHeight;
  const left = Math.min(window.innerWidth - w - 8, Math.max(8, x + 14));
  const top = y - hgt - 12 < 8 ? y + 16 : y - hgt - 12;
  tip.style.transform = `translate(${left}px, ${top}px)`;
}
export function hideTip() {
  if (tip) tip.hidden = true;
}

// ---- Tables with CSV export ----------------------------------------------------------------
export type Col<T> = {
  label: string;
  value: (r: T) => string | number | null | undefined;
  /** Optional rich cell; defaults to the formatted value. */
  cell?: (r: T) => Child;
  num?: boolean;
};

export function toCsv<T>(cols: Col<T>[], rows: T[]) {
  const q = (v: unknown) => {
    const t = v === null || v === undefined ? '' : String(v);
    // Quote, and defuse spreadsheet formulas from user-typed text.
    return /^[=+\-@]/.test(t) && !/^-?\d/.test(t) ? `"'${t.replace(/"/g, '""')}"` : /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return [cols.map((c) => q(c.label)).join(','), ...rows.map((r) => cols.map((c) => q(c.value(r))).join(','))].join('\n');
}

export function download(name: string, data: BlobPart, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function table<T>(cols: Col<T>[], rows: T[], opts: { csv?: string; empty?: string; limit?: number } = {}) {
  const limit = opts.limit ?? 15;
  let expanded = false;
  const tbody = h('tbody');
  const fill = () => {
    tbody.replaceChildren(
      ...rows.slice(0, expanded ? rows.length : limit).map((r) =>
        h('tr', {}, ...cols.map((c) => h('td', { class: c.num ? 'n' : undefined }, c.cell ? c.cell(r) : c.num ? num(Number(c.value(r))) : (c.value(r) ?? '–')))),
      ),
    );
  };
  fill();
  const more =
    rows.length > limit
      ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost', onclick: (e: Event) => {
          expanded = !expanded;
          (e.currentTarget as HTMLElement).textContent = expanded ? 'Show fewer' : `Show all ${rows.length}`;
          fill();
        } }, `Show all ${rows.length}`)
      : null;
  const csv = opts.csv
    ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost', onclick: () => download(`${opts.csv}.csv`, toCsv(cols, rows)) }, icon('download', 16), 'CSV')
    : null;
  if (!rows.length) return h('p', { class: 'empty' }, opts.empty ?? 'No data for this period yet.');
  return h(
    'div',
    { class: 'tbl' },
    h('div', { class: 'tbl-scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...cols.map((c) => h('th', { class: c.num ? 'n' : undefined, scope: 'col' }, c.label)))), tbody)),
    more || csv ? h('div', { class: 'tbl-foot' }, more, csv) : null,
  );
}
