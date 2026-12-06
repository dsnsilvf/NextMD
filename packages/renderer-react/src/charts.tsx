import type { RElement } from '@nextmd/core';
import { useLayoutEffect, useRef, useState } from 'react';
import { fmt, niceMax, setLoc } from './format';
import { useT } from './i18n';
const useLoc = () => setLoc(useT().numberLocale);

export interface Row { label: string; values: number[] }
export function rowsOf(node: RElement): Row[] {
  const data = node.props.data;
  if (Array.isArray(data)) {
    return data.slice(0, 500).map((d, i): Row => {
      if (typeof d === 'number') return { label: String(i + 1), values: [d] };
      const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
      const v = o.values ?? o.value;
      return { label: String(o.label ?? o.name ?? i + 1), values: (Array.isArray(v) ? v : [v]).map(Number).filter(Number.isFinite) };
    });
  }
  if (node.data?.kind !== 'pairs') return [];
  return node.data.rows.slice(0, 500).map((r) => ({ label: r.label, values: r.values.map(Number).filter((n) => Number.isFinite(n)) }));
}
const W = 480;
const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20}|(?:rgb|hsl|oklch|color-mix)a?\([0-9a-zA-Z.,%\s/-]{1,60}\)|var\(--[a-zA-Z0-9-]{1,40}\))$/;
const safeColor = (v: unknown): string | undefined => (typeof v === 'string' && COLOR_RE.test(v.trim()) ? v.trim() : undefined);
const num = (v: unknown, lo: number, hi: number): number | undefined => { const n = Number(v); return v === undefined || v === '' || !Number.isFinite(n) ? undefined : Math.min(hi, Math.max(lo, n)); };
export interface ChartOpts { H: number; stroke: number; grid: boolean; axes: boolean; markers: boolean; tooltip: boolean; ticks: number; curve: boolean; gradient: boolean; radius: number; ymin?: number; ymax?: number; color: (i: number) => string; labels?: boolean; legend?: boolean }
export function chartOpts(node: RElement, defH = 220): ChartOpts {
  const pr = node.props, asp = num(pr.aspect, 0.2, 5), pal = Array.isArray(pr.colors) ? pr.colors.map(safeColor).filter((c): c is string => !!c).slice(0, 24) : [];
  const one = safeColor(pr.color);
  return {
    H: asp ? Math.round(W / asp) : num(pr.height, 40, 2000) ?? defH, stroke: num(pr.stroke, 0.5, 12) ?? 2.5, grid: pr.grid !== false, axes: pr.axes !== false, markers: pr.markers !== false,
    tooltip: pr.tooltip !== false, ticks: Math.round(num(pr.ticks, 2, 10) ?? 4), curve: pr.curve === true, gradient: pr.gradient === true, radius: num(pr.radius, 0, 40) ?? 4,
    ymin: num(pr.ymin, -1e12, 1e12), ymax: num(pr.ymax, -1e12, 1e12), labels: typeof pr.labels === 'boolean' ? pr.labels : undefined, legend: typeof pr.legend === 'boolean' ? pr.legend : undefined,
    color: (i) => (pal.length ? pal[i % pal.length]! : one && i === 0 ? one : `var(--nmd-c${(i % 6) + 1})`),
  };
}
const smooth = (pts: readonly (readonly [number, number])[]) => pts.reduce((d, p, i, a) => { if (i === 0) return `M${p[0]},${p[1]}`; const q = a[i - 1]!, mx = (q[0] + p[0]) / 2; return `${d} C${mx},${q[1]} ${mx},${p[1]} ${p[0]},${p[1]}`; }, '');
let gid = 0;
/** Text alternative: the same data as a visually hidden table (first 50 rows), so a chart is never only a picture. */
const DataTable = ({ node }: { node: RElement }) => {
  useLoc();
  const rows = rowsOf(node).slice(0, 50), f = String(node.props.format);
  return rows.length ? <table className="sr-only"><caption>{String(node.props.title || node.name)}</caption><tbody>{rows.map((r, i) => <tr key={i}><th scope="row">{r.label}</th>{r.values.map((v, j) => <td key={j}>{fmt(v, f)}</td>)}</tr>)}</tbody></table> : null;
};
/** Cartesian charts draw in a fixed 480-unit viewBox. Text is counter-scaled (`--k` = 480 / rendered width) so axis labels stay ~constant in px at any width (2.7.1 debt). */
const Frame = ({ node, children, h }: { node: RElement; children: React.ReactNode; h: number }) => {
  const ref = useRef<SVGSVGElement>(null); const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return; const upd = () => { const w = el.getBoundingClientRect().width; if (w > 0) setK(W / w); };
    upd(); if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(upd); ro.observe(el); return () => ro.disconnect();
  }, []);
  return (
    <figure className="m-0">
      {node.props.title ? <figcaption className="mb-2 text-sm font-medium text-muted">{String(node.props.title)}</figcaption> : null}
      <svg ref={ref} viewBox={`0 0 ${W} ${h}`} className="nmd-chart block h-auto w-full" style={{ '--k': k } as React.CSSProperties} role="img" aria-label={String(node.props.title || node.name)}>{children}</svg>
      <DataTable node={node} />
    </figure>
  );
};
/** Value axis: linear (nice max) or logarithmic (decades; non-positive values clamp to the lower bound). Returns the position (0..1) of a value and the tick list. */
const domain = (o: ChartOpts, log: boolean, all: number[], loDefault: number) => {
  if (log) {
    const pos = all.filter((v) => v > 0), lo = o.ymin && o.ymin > 0 ? o.ymin : 10 ** Math.floor(Math.log10(Math.min(...pos, 1))), top = o.ymax && o.ymax > lo ? o.ymax : 10 ** Math.ceil(Math.log10(Math.max(...pos, lo * 10))), n = Math.max(1, Math.round(Math.log10(top / lo)));
    const span = Math.log10(top / lo) || 1;
    return { at: (v: number) => Math.min(1, Math.max(0, Math.log10(Math.max(v, lo) / lo) / span)), ticks: Array.from({ length: n + 1 }, (_, k) => ({ t: k / n, v: lo * 10 ** k })) };
  }
  const hi = o.ymax ?? niceMax(Math.max(...all, 0)), lo = o.ymin ?? loDefault, span = hi - lo || 1;
  return { at: (v: number) => (v - lo) / span, ticks: Array.from({ length: o.ticks + 1 }, (_, k) => ({ t: k / o.ticks, v: lo + (span * k) / o.ticks })) };
};
/** Optional axis titles (`xlabel`, `ylabel`): drawn inside the viewBox in the reserved margin. */
const Titles = ({ node, H, L, T, ph, pw }: { node: RElement; H: number; L: number; T: number; ph: number; pw: number }) => (
  <>
    {node.props.xlabel ? <text x={L + pw / 2} y={H - 2} textAnchor="middle" fontSize="11" fontWeight="500" fill="var(--nmd-muted)">{String(node.props.xlabel).slice(0, 60)}</text> : null}
    {node.props.ylabel ? <text transform={`translate(10 ${T + ph / 2}) rotate(-90)`} textAnchor="middle" fontSize="11" fontWeight="500" fill="var(--nmd-muted)">{String(node.props.ylabel).slice(0, 60)}</text> : null}
  </>
);

const Empty = ({ name }: { name: string }) => <div className="rounded-md border border-dashed border-line p-4 text-sm text-muted">@{name}: {useT().noData}</div>;

export function Bar({ node }: { node: RElement }) {
  useLoc();
  const o = chartOpts(node), rows = rowsOf(node), H = o.H, f = String(node.props.format);
  if (!rows.length) return <Empty name={node.name} />;
  const L = (o.axes ? 44 : 8) + (node.props.ylabel ? 14 : 0), B = (o.axes ? 26 : 8) + (node.props.xlabel ? 14 : 0), T = 16, ph = H - B - T, pw = W - L - 8, id = `nmd-g${++gid}`;
  const dom = domain(o, node.props.yscale === 'log', rows.map((r) => r.values[0] ?? 0), 0);
  const bw = pw / rows.length, showLabels = o.labels ?? rows.length <= 24;
  return (
    <Frame node={node} h={H}>
      {o.gradient ? <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={o.color(0)} /><stop offset="1" stopColor={o.color(0)} stopOpacity=".25" /></linearGradient></defs> : null}
      {o.grid || o.axes ? dom.ticks.map(({ t, v }) => (
        <g key={t}>{o.grid ? <line x1={L} x2={W - 8} y1={T + ph * (1 - t)} y2={T + ph * (1 - t)} stroke="var(--nmd-border)" /> : null}{o.axes ? <text x={L - 6} y={T + ph * (1 - t)} textAnchor="end" dominantBaseline="central" fontSize="10" fill="var(--nmd-muted)">{fmt(v, f)}</text> : null}</g>
      )) : null}
      <Titles node={node} H={H} L={L} T={T} ph={ph} pw={pw} />
      {rows.map((r, i) => {
        const v = r.values[0] ?? 0, h = Math.max(0, Math.min(ph, dom.at(v) * ph));
        return (
          <g key={i}>
            <rect x={L + i * bw + bw * 0.18} y={T + ph - h} width={bw * 0.64} height={h} rx={o.radius} fill={o.gradient ? `url(#${id})` : o.color(node.props.colors ? i : 0)}>{o.tooltip ? <title>{`${r.label}: ${fmt(v, f)}`}</title> : null}</rect>
            {showLabels ? <text x={L + i * bw + bw / 2} y={T + ph - h - 4} textAnchor="middle" fontSize="10" fill="var(--nmd-fg)">{fmt(v, f)}</text> : null}
            {o.axes ? <text x={L + i * bw + bw / 2} y={H - 8 - (node.props.xlabel ? 14 : 0)} textAnchor="middle" fontSize="11" fill="var(--nmd-muted)">{r.label}</text> : null}
          </g>
        );
      })}
    </Frame>
  );
}

export function Line({ node, area }: { node: RElement; area?: boolean }) {
  useLoc();
  const o = chartOpts(node), rows = rowsOf(node), H = o.H, f = String(node.props.format);
  if (!rows.length) return <Empty name={node.name} />;
  const L = (o.axes ? 44 : 8) + (node.props.ylabel ? 14 : 0), B = (o.axes ? 26 : 8) + (node.props.xlabel ? 14 : 0), T = 16, ph = H - B - T, pw = W - L - 16, id = `nmd-g${++gid}`;
  const series = Math.max(...rows.map((r) => r.values.length), 1);
  const all = rows.flatMap((r) => r.values);
  const dom = domain(o, node.props.yscale === 'log', all, Math.min(0, ...all));
  const x = (i: number) => L + (rows.length === 1 ? pw / 2 : (i / (rows.length - 1)) * pw);
  const y = (v: number) => T + ph * (1 - dom.at(v));
  return (
    <Frame node={node} h={H}>
      {o.gradient ? <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={o.color(0)} stopOpacity=".5" /><stop offset="1" stopColor={o.color(0)} stopOpacity="0" /></linearGradient></defs> : null}
      <Titles node={node} H={H} L={L} T={T} ph={ph} pw={pw} />
      {o.grid || o.axes ? dom.ticks.map(({ t, v }) => (<g key={t}>{o.grid ? <line x1={L} x2={W - 8} y1={T + ph * (1 - t)} y2={T + ph * (1 - t)} stroke="var(--nmd-border)" /> : null}{o.axes ? <text x={L - 6} y={T + ph * (1 - t)} textAnchor="end" dominantBaseline="central" fontSize="10" fill="var(--nmd-muted)">{fmt(v, f)}</text> : null}</g>)) : null}
      {Array.from({ length: series }, (_, s) => {
        const pts = rows.map((r, i) => (r.values[s] === undefined ? null : [x(i), y(r.values[s]!)] as const)).filter((p): p is readonly [number, number] => p !== null);
        return (
          <g key={s}>
            {(s === 0 || area) && pts.length > 1 ? <polygon points={`${pts.map((p) => p.join(',')).join(' ')} ${pts.at(-1)![0]},${T + ph} ${pts[0]![0]},${T + ph}`} fill={o.gradient && s === 0 ? `url(#${id})` : o.color(s)} opacity={o.gradient && s === 0 ? 1 : area ? 0.28 : 0.12} /> : null}
            {o.curve ? <path d={smooth(pts)} fill="none" stroke={o.color(s)} strokeWidth={o.stroke} strokeLinecap="round" /> : <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={o.color(s)} strokeWidth={o.stroke} strokeLinejoin="round" />}
            {o.labels === true ? pts.map((p, i) => <text key={`v${i}`} x={p[0]} y={p[1] - 8} textAnchor="middle" fontSize="10" fill="var(--nmd-fg)">{fmt(rows[i]!.values[s], f)}</text>) : null}
            {o.markers ? pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={Math.max(2, o.stroke * 1.4)} fill={o.color(s)}>{o.tooltip ? <title>{`${rows[i]!.label}: ${fmt(rows[i]!.values[s], f)}`}</title> : null}</circle>) : null}
          </g>
        );
      })}
      {o.axes ? rows.map((r, i) => <text key={i} x={x(i)} y={H - 8 - (node.props.xlabel ? 14 : 0)} textAnchor="middle" fontSize="11" fill="var(--nmd-muted)">{r.label}</text>) : null}
    </Frame>
  );
}

export function Donut({ node, pie }: { node: RElement; pie?: boolean }) {
  useLoc();
  const o = chartOpts(node), rows = rowsOf(node).filter((r) => (r.values[0] ?? 0) > 0), f = String(node.props.format);
  if (!rows.length) return <Empty name={node.name} />;
  const total = rows.reduce((a, r) => a + r.values[0]!, 0), R = 70, rr = pie ? R / 2 : R, sw = pie ? R : o.stroke === 2.5 ? 28 : o.stroke * 6, circ = 2 * Math.PI * rr;       // a pie is a stroke of width R on a circle of radius R/2: a full disc, no hole
  let acc = 0;
  return (
    <figure className="m-0">
      {node.props.title ? <figcaption className="mb-2 text-sm font-medium text-muted">{String(node.props.title)}</figcaption> : null}
      <div className="flex flex-wrap items-center gap-6">
        <svg viewBox="0 0 200 200" className="h-44 w-44 shrink-0" role="img" aria-label={String(node.props.title || 'donut')}>
          <g transform="rotate(-90 100 100)">
            {rows.map((r, i) => {
              const len = (r.values[0]! / total) * circ, el = <circle key={i} cx="100" cy="100" r={rr} fill="none" stroke={o.color(i)} strokeWidth={sw} strokeDasharray={`${len} ${circ}`} strokeDashoffset={-acc}>{o.tooltip ? <title>{`${r.label}: ${fmt(r.values[0], f)}`}</title> : null}</circle>;
              acc += len; return el;
            })}
          </g>
          {pie ? null : <text x="100" y="100" textAnchor="middle" dominantBaseline="central" fontSize="22" fontWeight="600" fill="var(--nmd-fg)">{fmt(total, f)}</text>}
        </svg>
        {o.legend === false ? null : <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
          {rows.map((r, i) => <li key={i} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: o.color(i) }} /><span>{r.label}</span><span className="text-muted">{Math.round((r.values[0]! / total) * 100)}%</span></li>)}
        </ul>}
      </div>
    </figure>
  );
}

export function Scatter({ node }: { node: RElement }) {
  useLoc();
  const o = chartOpts(node), raw = rowsOf(node), H = o.H;
  const pts = raw.map((r) => ({ x: Number(r.label), y: r.values[0] ?? NaN })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!pts.length) return <Empty name={node.name} />;
  const L = 44, B = 26, T = 16, ph = H - B - T, pw = W - L - 16;
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), ym = niceMax(Math.max(...pts.map((p) => p.y)));
  return (
    <Frame node={node} h={H}>
      {o.grid || o.axes ? [0, 0.5, 1].map((t) => (<g key={t}>{o.grid ? <line x1={L} x2={W - 8} y1={T + ph * (1 - t)} y2={T + ph * (1 - t)} stroke="var(--nmd-border)" /> : null}{o.axes ? <text x={L - 6} y={T + ph * (1 - t)} textAnchor="end" dominantBaseline="central" fontSize="10" fill="var(--nmd-muted)">{fmt(ym * t)}</text> : null}</g>)) : null}
      {o.axes ? [0, 0.5, 1].map((t) => <text key={t} x={L + pw * t} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--nmd-muted)">{fmt(x0 + (x1 - x0) * t)}</text>) : null}
      {pts.map((p, i) => <circle key={i} cx={L + (x1 === x0 ? pw / 2 : ((p.x - x0) / (x1 - x0)) * pw)} cy={T + ph * (1 - p.y / ym)} r="5" fill={o.color(0)} opacity=".75">{o.tooltip ? <title>{`(${p.x}, ${p.y})`}</title> : null}</circle>)}
    </Frame>
  );
}

export function Radar({ node }: { node: RElement }) {
  useLoc();
  const rows = rowsOf(node).filter((r) => r.values.length), n = rows.length;
  if (n < 3) return <div className="rounded-md border border-dashed border-line p-4 text-sm text-muted">@chart.radar needs at least 3 axes</div>;
  const o = chartOpts(node, 260), H = o.H, cx = W / 2, cy = H / 2, R = H / 2 - 36;
  const max = niceMax(Math.max(...rows.map((r) => r.values[0]!)));
  const pt = (i: number, k: number) => [cx + Math.sin((2 * Math.PI * i) / n) * R * k, cy - Math.cos((2 * Math.PI * i) / n) * R * k] as const;
  return (
    <Frame node={node} h={H}>
      {o.grid ? [0.25, 0.5, 0.75, 1].map((k) => <polygon key={k} points={rows.map((_, i) => pt(i, k).join(',')).join(' ')} fill="none" stroke="var(--nmd-border)" />) : null}
      {o.grid ? rows.map((_, i) => <line key={i} x1={cx} y1={cy} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} stroke="var(--nmd-border)" />) : null}
      <polygon points={rows.map((r, i) => pt(i, r.values[0]! / max).join(',')).join(' ')} fill={o.color(0)} fillOpacity=".25" stroke={o.color(0)} strokeWidth={o.stroke} />
      {o.axes ? rows.map((r, i) => { const [lx, ly] = pt(i, 1.14); return <text key={i} x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontSize="11" fill="var(--nmd-muted)">{o.tooltip ? <title>{`${r.label}: ${r.values[0]}`}</title> : null}{r.label}</text>; }) : null}
    </Frame>
  );
}

export function Gauge({ node }: { node: RElement }) {
  useLoc();
  const min = Number(node.props.min) || 0, max = Number(node.props.max) || 100, f = String(node.props.format);
  const v = Math.min(max, Math.max(min, Number(node.props.value) || 0)), t = (v - min) / (max - min || 1);
  const R = 80, cx = 100, cy = 100, pt = (k: number) => [cx - Math.cos(Math.PI * k) * R, cy - Math.sin(Math.PI * k) * R] as const;
  const [x1, y1] = pt(0), [x2, y2] = pt(1), [x3, y3] = pt(t);
  const color = t < 0.34 ? 'var(--nmd-err)' : t < 0.67 ? 'var(--nmd-warn)' : 'var(--nmd-ok)';
  return (
    <figure className="m-0 w-full max-w-xs">
      <svg viewBox="0 0 200 120" className="block w-full" role="meter" aria-valuenow={v} aria-valuemin={min} aria-valuemax={max} aria-label={String(node.props.label || 'gauge')}>
        <path d={`M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}`} fill="none" stroke="var(--nmd-border)" strokeWidth="16" strokeLinecap="round" />
        {t > 0 ? <path d={`M${x1} ${y1} A${R} ${R} 0 0 1 ${x3} ${y3}`} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round" style={{ transition: 'all .4s' }} /> : null}
        <text x="100" y="92" textAnchor="middle" fontSize="26" fontWeight="600" fill="var(--nmd-fg)">{fmt(v, f)}</text>
        <text x="100" y="112" textAnchor="middle" fontSize="11" fill="var(--nmd-muted)">{String(node.props.label || '')}</text>
      </svg>
    </figure>
  );
}

export function Heatmap({ node }: { node: RElement }) {
  useLoc();
  const rows = node.data?.kind === 'rows' ? node.data.rows : [];
  if (rows.length < 2) return <Empty name={node.name} />;
  const head = rows[0]!.slice(1), body = rows.slice(1).map((r) => ({ label: r[0] ?? '', vals: r.slice(1).map(Number) }));
  const all = body.flatMap((r) => r.vals).filter(Number.isFinite), lo = Math.min(...all), hi = Math.max(...all);
  return (
    <figure className="m-0 overflow-x-auto">
      {node.props.title ? <figcaption className="mb-2 text-sm font-medium text-muted">{String(node.props.title)}</figcaption> : null}
      <div className="grid gap-1 text-xs" style={{ gridTemplateColumns: `auto repeat(${head.length}, minmax(2.5rem, 1fr))` }} role="table">
        <div />{head.map((h, i) => <div key={i} className="px-1 text-center text-muted">{h}</div>)}
        {body.map((r, i) => (<div key={i} className="contents"><div className="pr-2 text-muted">{r.label}</div>{head.map((_, j) => { const v = r.vals[j]!, k = (v - lo) / (hi - lo || 1); return <div key={j} title={`${r.label} / ${head[j]}: ${v}`} className="rounded py-1.5 text-center tabular-nums" style={{ background: `color-mix(in srgb, var(--nmd-accent) ${Math.round(10 + k * 80)}%, transparent)`, color: k > 0.6 ? 'var(--nmd-accent-fg)' : 'var(--nmd-fg)' }}>{Number.isFinite(v) ? v : ''}</div>; })}</div>))}
      </div>
    </figure>
  );
}
