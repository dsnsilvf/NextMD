import type { RElement } from '@nextmd/core';
import { fmt, niceMax } from './format';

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
const C = (i: number) => `var(--nmd-c${(i % 6) + 1})`;
const Frame = ({ node, children, h }: { node: RElement; children: React.ReactNode; h: number }) => (
  <figure className="m-0">
    {node.props.title ? <figcaption className="mb-2 text-sm font-medium text-muted">{String(node.props.title)}</figcaption> : null}
    <svg viewBox={`0 0 ${W} ${h}`} className="block h-auto w-full" role="img" aria-label={String(node.props.title || node.name)}>{children}</svg>
  </figure>
);
const Empty = ({ name }: { name: string }) => <div className="rounded-md border border-dashed border-line p-4 text-sm text-muted">@{name}: no data</div>;

export function Bar({ node }: { node: RElement }) {
  const rows = rowsOf(node), H = Number(node.props.height) || 220, f = String(node.props.format);
  if (!rows.length) return <Empty name={node.name} />;
  const L = 44, B = 26, T = 16, ph = H - B - T, pw = W - L - 8;
  const max = niceMax(Math.max(...rows.map((r) => r.values[0] ?? 0), 0));
  const bw = pw / rows.length;
  return (
    <Frame node={node} h={H}>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}><line x1={L} x2={W - 8} y1={T + ph * (1 - t)} y2={T + ph * (1 - t)} stroke="var(--nmd-border)" /><text x={L - 6} y={T + ph * (1 - t)} textAnchor="end" dominantBaseline="central" fontSize="10" fill="var(--nmd-muted)">{fmt(max * t, f)}</text></g>
      ))}
      {rows.map((r, i) => {
        const v = r.values[0] ?? 0, h = (v / max) * ph;
        return (
          <g key={i}>
            <rect x={L + i * bw + bw * 0.18} y={T + ph - h} width={bw * 0.64} height={h} rx={4} fill={C(0)}><title>{`${r.label}: ${fmt(v, f)}`}</title></rect>
            <text x={L + i * bw + bw / 2} y={T + ph - h - 4} textAnchor="middle" fontSize="10" fill="var(--nmd-fg)">{fmt(v, f)}</text>
            <text x={L + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--nmd-muted)">{r.label}</text>
          </g>
        );
      })}
    </Frame>
  );
}

export function Line({ node, area }: { node: RElement; area?: boolean }) {
  const rows = rowsOf(node), H = Number(node.props.height) || 220, f = String(node.props.format);
  if (!rows.length) return <Empty name={node.name} />;
  const L = 44, B = 26, T = 16, ph = H - B - T, pw = W - L - 16;
  const series = Math.max(...rows.map((r) => r.values.length), 1);
  const all = rows.flatMap((r) => r.values);
  const max = niceMax(Math.max(...all, 0)), min = Math.min(0, ...all);
  const x = (i: number) => L + (rows.length === 1 ? pw / 2 : (i / (rows.length - 1)) * pw);
  const y = (v: number) => T + ph * (1 - (v - min) / (max - min || 1));
  return (
    <Frame node={node} h={H}>
      {[0, 0.5, 1].map((t) => (<g key={t}><line x1={L} x2={W - 8} y1={T + ph * (1 - t)} y2={T + ph * (1 - t)} stroke="var(--nmd-border)" /><text x={L - 6} y={T + ph * (1 - t)} textAnchor="end" dominantBaseline="central" fontSize="10" fill="var(--nmd-muted)">{fmt(min + (max - min) * t, f)}</text></g>))}
      {Array.from({ length: series }, (_, s) => {
        const pts = rows.map((r, i) => (r.values[s] === undefined ? null : [x(i), y(r.values[s]!)] as const)).filter((p): p is readonly [number, number] => p !== null);
        return (
          <g key={s}>
            {(s === 0 || area) && pts.length > 1 ? <polygon points={`${pts.map((p) => p.join(',')).join(' ')} ${pts.at(-1)![0]},${T + ph} ${pts[0]![0]},${T + ph}`} fill={C(s)} opacity={area ? '.28' : '.12'} /> : null}
            <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={C(s)} strokeWidth="2.5" strokeLinejoin="round" />
            {pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3.5" fill={C(s)}><title>{`${rows[i]!.label}: ${fmt(rows[i]!.values[s], f)}`}</title></circle>)}
          </g>
        );
      })}
      {rows.map((r, i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--nmd-muted)">{r.label}</text>)}
    </Frame>
  );
}

export function Donut({ node, pie }: { node: RElement; pie?: boolean }) {
  const rows = rowsOf(node).filter((r) => (r.values[0] ?? 0) > 0), f = String(node.props.format);
  if (!rows.length) return <Empty name={node.name} />;
  const total = rows.reduce((a, r) => a + r.values[0]!, 0), R = 70, circ = 2 * Math.PI * R;
  let acc = 0;
  return (
    <figure className="m-0">
      {node.props.title ? <figcaption className="mb-2 text-sm font-medium text-muted">{String(node.props.title)}</figcaption> : null}
      <div className="flex flex-wrap items-center gap-6">
        <svg viewBox="0 0 200 200" className="h-44 w-44 shrink-0" role="img" aria-label={String(node.props.title || 'donut')}>
          <g transform="rotate(-90 100 100)">
            {rows.map((r, i) => {
              const len = (r.values[0]! / total) * circ, el = <circle key={i} cx="100" cy="100" r={pie ? R - 21 : R} fill="none" stroke={C(i)} strokeWidth={pie ? 70 : 28} strokeDasharray={`${pie ? len * (R - 21) / R : len} ${circ}`} strokeDashoffset={-acc}><title>{`${r.label}: ${fmt(r.values[0], f)}`}</title></circle>;
              acc += len; return el;
            })}
          </g>
          {pie ? null : <text x="100" y="100" textAnchor="middle" dominantBaseline="central" fontSize="22" fontWeight="600" fill="var(--nmd-fg)">{fmt(total, f)}</text>}
        </svg>
        <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
          {rows.map((r, i) => <li key={i} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm" style={{ background: C(i) }} /><span>{r.label}</span><span className="text-muted">{Math.round((r.values[0]! / total) * 100)}%</span></li>)}
        </ul>
      </div>
    </figure>
  );
}

export function Scatter({ node }: { node: RElement }) {
  const raw = rowsOf(node), H = Number(node.props.height) || 220;
  const pts = raw.map((r) => ({ x: Number(r.label), y: r.values[0] ?? NaN })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!pts.length) return <Empty name={node.name} />;
  const L = 44, B = 26, T = 16, ph = H - B - T, pw = W - L - 16;
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x)), ym = niceMax(Math.max(...pts.map((p) => p.y)));
  return (
    <Frame node={node} h={H}>
      {[0, 0.5, 1].map((t) => (<g key={t}><line x1={L} x2={W - 8} y1={T + ph * (1 - t)} y2={T + ph * (1 - t)} stroke="var(--nmd-border)" /><text x={L - 6} y={T + ph * (1 - t)} textAnchor="end" dominantBaseline="central" fontSize="10" fill="var(--nmd-muted)">{fmt(ym * t)}</text></g>))}
      {[0, 0.5, 1].map((t) => <text key={t} x={L + pw * t} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--nmd-muted)">{fmt(x0 + (x1 - x0) * t)}</text>)}
      {pts.map((p, i) => <circle key={i} cx={L + (x1 === x0 ? pw / 2 : ((p.x - x0) / (x1 - x0)) * pw)} cy={T + ph * (1 - p.y / ym)} r="5" fill={C(0)} opacity=".75"><title>{`(${p.x}, ${p.y})`}</title></circle>)}
    </Frame>
  );
}

export function Radar({ node }: { node: RElement }) {
  const rows = rowsOf(node).filter((r) => r.values.length), n = rows.length;
  if (n < 3) return <div className="rounded-md border border-dashed border-line p-4 text-sm text-muted">@chart.radar needs at least 3 axes</div>;
  const H = Number(node.props.height) || 260, cx = W / 2, cy = H / 2, R = H / 2 - 36;
  const max = niceMax(Math.max(...rows.map((r) => r.values[0]!)));
  const pt = (i: number, k: number) => [cx + Math.sin((2 * Math.PI * i) / n) * R * k, cy - Math.cos((2 * Math.PI * i) / n) * R * k] as const;
  return (
    <Frame node={node} h={H}>
      {[0.25, 0.5, 0.75, 1].map((k) => <polygon key={k} points={rows.map((_, i) => pt(i, k).join(',')).join(' ')} fill="none" stroke="var(--nmd-border)" />)}
      {rows.map((_, i) => <line key={i} x1={cx} y1={cy} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} stroke="var(--nmd-border)" />)}
      <polygon points={rows.map((r, i) => pt(i, r.values[0]! / max).join(',')).join(' ')} fill={C(0)} fillOpacity=".25" stroke={C(0)} strokeWidth="2.5" />
      {rows.map((r, i) => { const [lx, ly] = pt(i, 1.14); return <text key={i} x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontSize="11" fill="var(--nmd-muted)"><title>{`${r.label}: ${r.values[0]}`}</title>{r.label}</text>; })}
    </Frame>
  );
}

export function Gauge({ node }: { node: RElement }) {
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
  const rows = node.data?.kind === 'rows' ? node.data.rows : [];
  if (rows.length < 2) return <Empty name={node.name} />;
  const head = rows[0]!.slice(1), body = rows.slice(1).map((r) => ({ label: r[0] ?? '', vals: r.slice(1).map(Number) }));
  const all = body.flatMap((r) => r.vals).filter(Number.isFinite), lo = Math.min(...all), hi = Math.max(...all);
  return (
    <figure className="m-0 overflow-x-auto">
      {node.props.title ? <figcaption className="mb-2 text-sm font-medium text-muted">{String(node.props.title)}</figcaption> : null}
      <div className="grid gap-1 text-xs" style={{ gridTemplateColumns: `auto repeat(${head.length}, minmax(2.5rem, 1fr))` }} role="table">
        <div />{head.map((h, i) => <div key={i} className="px-1 text-center text-muted">{h}</div>)}
        {body.map((r, i) => (<div key={i} className="contents"><div className="pr-2 text-muted">{r.label}</div>{head.map((_, j) => { const v = r.vals[j]!, k = (v - lo) / (hi - lo || 1); return <div key={j} title={`${r.label} / ${head[j]}: ${v}`} className="rounded py-1.5 text-center tabular-nums" style={{ background: `color-mix(in srgb, var(--nmd-accent) ${Math.round(10 + k * 80)}%, transparent)`, color: k > 0.6 ? '#fff' : 'var(--nmd-fg)' }}>{Number.isFinite(v) ? v : ''}</div>; })}</div>))}
      </div>
    </figure>
  );
}
