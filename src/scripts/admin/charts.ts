// Hand-written SVG charts for the admin panel (no chart library), following the dataviz rules:
// one y-axis, 2px lines, recessive grid, legend plus direct labels for 2+ series, a crosshair
// tooltip on line charts, per-mark tooltips on bars, a table view for every chart, and colours
// from validated slots (CSS variables --c1, --c2 for light and dark).
import { h, s, icon, num, compact, pct, dayLabel, showTip, hideTip, table, type Col } from './dom';

export type Series = { name: string; color: string; values: number[] };

function niceMax(v: number) {
  if (v <= 0) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

const css = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || v;

/**
 * Line chart over days. Re-draws on resize. Comes with a "Table" toggle.
 * @param days ISO dates, one per value.
 */
export function lineChart(days: string[], series: Series[], opts: { label: string; height?: number; csv?: string } = { label: '' }) {
  const H = opts.height ?? 240;
  const box = h('div', { class: 'lc', role: 'img', 'aria-label': opts.label });
  const legend =
    series.length > 1
      ? h('ul', { class: 'legend', role: 'list' }, ...series.map((sr) => h('li', {}, h('span', { class: 'sw line', style: `background:${css(sr.color)}` }), sr.name)))
      : null;

  const draw = () => {
    const W = Math.max(280, box.clientWidth || 600);
    const m = { t: 12, r: series.length > 1 && W > 520 ? 76 : 14, b: 26, l: 44 };
    const iw = W - m.l - m.r;
    const ih = H - m.t - m.b;
    const max = niceMax(Math.max(1, ...series.flatMap((x) => x.values)));
    const n = days.length;
    const x = (i: number) => m.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
    const y = (v: number) => m.t + ih - (v / max) * ih;
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' });

    // Grid and y labels (recessive)
    for (let k = 0; k <= 4; k++) {
      const v = (max / 4) * k;
      svg.append(s('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: k === 0 ? 'axis' : 'grid' }));
      const t = s('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'tick' });
      t.textContent = compact(v);
      svg.append(t);
    }
    // x labels: about 6, never crowded
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 80))));
    for (let i = 0; i < n; i += step) {
      const t = s('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : 'middle', class: 'tick' });
      t.textContent = dayLabel(days[i]);
      svg.append(t);
    }
    // Lines
    const ends: { y: number; sr: Series }[] = [];
    for (const sr of series) {
      const col = css(sr.color);
      const d = sr.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
      svg.append(s('path', { d, fill: 'none', stroke: col, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      if (n === 1) svg.append(s('circle', { cx: x(0), cy: y(sr.values[0]), r: 4, fill: col }));
      ends.push({ y: y(sr.values[n - 1] ?? 0), sr });
    }
    // Direct labels at the right end, nudged apart
    if (series.length > 1 && m.r > 40) {
      ends.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
      for (const e of ends) {
        const t = s('text', { x: W - m.r + 8, y: e.y + 4, class: 'end-label' });
        t.textContent = e.sr.name;
        svg.append(t);
      }
    }
    // Crosshair
    const cross = s('line', { y1: m.t, y2: m.t + ih, class: 'cross', visibility: 'hidden' });
    const dots = series.map((sr) => s('circle', { r: 4.5, fill: css(sr.color), class: 'dot', visibility: 'hidden' }));
    svg.append(cross, ...dots);
    const hit = s('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent', tabindex: 0, class: 'hit' });
    let cur = -1;
    const at = (i: number, cx: number, cy: number) => {
      cur = Math.max(0, Math.min(n - 1, i));
      cross.setAttribute('x1', String(x(cur)));
      cross.setAttribute('x2', String(x(cur)));
      cross.setAttribute('visibility', 'visible');
      dots.forEach((d, k) => {
        d.setAttribute('cx', String(x(cur)));
        d.setAttribute('cy', String(y(series[k].values[cur])));
        d.setAttribute('visibility', 'visible');
      });
      showTip(cx, cy, [dayLabel(days[cur], { weekday: 'short', day: 'numeric', month: 'short' }), ...series.map((sr) => [css(sr.color), sr.name, num(sr.values[cur])] as [string, string, string])]);
    };
    const off = () => {
      cross.setAttribute('visibility', 'hidden');
      dots.forEach((d) => d.setAttribute('visibility', 'hidden'));
      hideTip();
    };
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      at(Math.round(((px - m.l) / iw) * (n - 1)), e.clientX, e.clientY);
    });
    hit.addEventListener('pointerleave', off);
    hit.addEventListener('blur', off);
    hit.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const i = cur < 0 ? n - 1 : cur + (e.key === 'ArrowRight' ? 1 : -1);
      const ci = Math.max(0, Math.min(n - 1, i));
      at(ci, r.left + (x(ci) / W) * r.width, r.top + (m.t / H) * r.height + 20);
    });
    svg.append(hit);
    box.replaceChildren(svg);
  };
  new ResizeObserver(() => draw()).observe(box);
  requestAnimationFrame(draw);

  const cols: Col<number>[] = [{ label: 'Date', value: (i) => days[i] }, ...series.map((sr) => ({ label: sr.name, value: (i: number) => sr.values[i], num: true }))];
  return withTable(h('div', { class: 'chart' }, legend, box), () => table(cols, days.map((_, i) => i).reverse(), { csv: opts.csv, limit: 31 }));
}

/** A chart with a Chart | Table switch above it. */
export function withTable(chart: HTMLElement, makeTable: () => HTMLElement) {
  const wrap = h('div', { class: 'viz' });
  let tbl: HTMLElement | null = null;
  const btn = h('button', { type: 'button', class: 'btn btn-sm btn-ghost viz-toggle', 'aria-pressed': 'false' }, 'Table');
  btn.addEventListener('click', () => {
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Chart' : 'Table';
    tbl ??= makeTable();
    chart.hidden = on;
    tbl.hidden = !on;
    if (!tbl.isConnected) wrap.append(tbl);
  });
  wrap.append(btn, chart);
  return wrap;
}

/** Ranked horizontal bars with labels and values (one series, one colour). */
export function barList(rows: { label: string; value: number; sub?: string; href?: string }[], opts: { unit?: string; limit?: number; empty?: string; csv?: string; valueLabel?: string } = {}) {
  if (!rows.length) return h('p', { class: 'empty' }, opts.empty ?? 'No data for this period yet.');
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  const max = Math.max(...rows.map((r) => r.value)) || 1;
  const shown = rows.slice(0, opts.limit ?? 8);
  const list = h(
    'ol',
    { class: 'bars', role: 'list' },
    ...shown.map((r) => {
      const li = h(
        'li',
        { tabindex: 0 },
        h('span', { class: 'bar-l' }, r.href ? h('a', { href: r.href, target: '_blank', rel: 'noopener' }, r.label) : r.label, r.sub ? h('small', {}, ` ${r.sub}`) : null),
        h('b', { class: 'bar-v' }, num(r.value)),
        h('span', { class: 'bar-t' }, h('span', { class: 'bar-f', style: `width:${Math.max(1.5, (r.value / max) * 100)}%` })),
      );
      const tip = (cx: number, cy: number) => showTip(cx, cy, [r.label, [css('--c1'), opts.valueLabel ?? 'Count', num(r.value)], [css('--c1'), 'Share', pct(r.value / total)]]);
      li.addEventListener('pointermove', (e) => tip(e.clientX, e.clientY));
      li.addEventListener('pointerleave', hideTip);
      li.addEventListener('focus', () => {
        const b = li.getBoundingClientRect();
        tip(b.left + b.width / 2, b.top);
      });
      li.addEventListener('blur', hideTip);
      return li;
    }),
  );
  return withTable(list, () =>
    table(
      [
        { label: 'Name', value: (r) => r.label },
        { label: opts.valueLabel ?? 'Count', value: (r) => r.value, num: true },
        { label: 'Share', value: (r) => pct(r.value / total) },
      ],
      rows,
      { csv: opts.csv, limit: 25 },
    ),
  );
}

/** Core Web Vitals: one 100% bar per metric, good / needs improvement / poor (status colours). */
export function vitalsBars(metrics: { metric: string; good: number; ni: number; poor: number; avg: number }[]) {
  const order = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'];
  const names: Record<string, string> = {
    LCP: 'Largest Contentful Paint', INP: 'Interaction to Next Paint', CLS: 'Cumulative Layout Shift', FCP: 'First Contentful Paint', TTFB: 'Time to First Byte',
  };
  const fmt = (m: string, v: number) => (m === 'CLS' ? v.toFixed(3) : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
  const parts = [
    ['good', 'Good', 'check', '--st-good'],
    ['ni', 'Needs improvement', 'info', '--st-warn'],
    ['poor', 'Poor', 'x', '--st-bad'],
  ] as const;
  const rows = order.map((k) => metrics.find((m) => m.metric === k)).filter(Boolean) as typeof metrics;
  if (!rows.length) return h('p', { class: 'empty' }, 'No Core Web Vitals yet. They arrive as real visitors use the site.');
  const legend = h('ul', { class: 'legend', role: 'list' }, ...parts.map(([, label, ic, v]) => h('li', {}, h('span', { class: 'sw', style: `background:${css(v)}` }), icon(ic, 14), label)));
  const list = h(
    'ul',
    { class: 'vitals', role: 'list' },
    ...rows.map((m) => {
      const n = m.good + m.ni + m.poor || 1;
      const goodShare = m.good / n;
      const verdict = goodShare >= 0.75 ? parts[0] : m.poor / n > 0.25 ? parts[2] : parts[1];
      return h(
        'li',
        {},
        h('div', { class: 'v-head' },
          h('b', {}, m.metric), h('span', { class: 'v-name' }, names[m.metric]),
          h('span', { class: `v-verdict st-${verdict[0]}` }, icon(verdict[2], 14), verdict[1]),
        ),
        h('div', { class: 'v-bar' }, ...parts.map(([k, label, , v]) => {
          const share = m[k] / n;
          if (!share) return null;
          const seg = h('span', { class: 'v-seg', style: `width:${share * 100}%;background:${css(v)}`, tabindex: 0 });
          const tip = (cx: number, cy: number) => showTip(cx, cy, [`${m.metric}: ${label}`, [css(v), 'Visits', num(m[k])], [css(v), 'Share', pct(share)]]);
          seg.addEventListener('pointermove', (e) => tip(e.clientX, e.clientY));
          seg.addEventListener('pointerleave', hideTip);
          seg.addEventListener('focus', () => { const b = seg.getBoundingClientRect(); tip(b.left + b.width / 2, b.top); });
          seg.addEventListener('blur', hideTip);
          return seg;
        })),
        h('div', { class: 'v-foot' }, h('span', {}, `${pct(goodShare, 0)} good`), h('span', {}, `average ${fmt(m.metric, m.avg)}`), h('span', {}, `${num(n)} visits`)),
      );
    }),
  );
  return withTable(h('div', {}, legend, list), () =>
    table(
      [
        { label: 'Metric', value: (m) => m.metric },
        { label: 'Good', value: (m) => m.good, num: true },
        { label: 'Needs improvement', value: (m) => m.ni, num: true },
        { label: 'Poor', value: (m) => m.poor, num: true },
        { label: 'Average', value: (m) => fmt(m.metric, m.avg) },
      ],
      rows,
      { csv: 'core-web-vitals' },
    ),
  );
}

/** Stat tile: label, big number, change against the previous period (null = no earlier data, undefined = not compared). */
export function tile(label: string, value: string, change?: number | null, opts: { hint?: string; invert?: boolean } = {}) {
  const up = typeof change === 'number' && change > 0.0005;
  const down = typeof change === 'number' && change < -0.0005;
  const good = opts.invert ? down : up;
  const bad = opts.invert ? up : down;
  return h(
    'div',
    { class: 'tile' },
    h('span', { class: 'tile-l' }, label),
    h('b', { class: 'tile-v' }, value),
    change === undefined
      ? null
      : h(
          'span',
          { class: `tile-d ${good ? 'is-good' : bad ? 'is-bad' : ''}` },
          change === null ? 'no earlier data' : `${up ? '▲' : down ? '▼' : '■'} ${pct(Math.abs(change), 0)} vs previous`,
        ),
    opts.hint ? h('span', { class: 'tile-h' }, opts.hint) : null,
  );
}
