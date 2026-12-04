import { createRoot } from 'react-dom/client';
import data from '../../../scenarios/B03/data.json';
const Icon = ({ n }) => <svg className="size-[18px] flex-none"><use href={`icons.svg#${n}`} /></svg>;
const W = 600, H = 180, max = Math.max(...data.revenue), min = Math.min(...data.revenue);
const pts = data.revenue.map((v, i) => [(i * W) / 11, H - 4 - ((v - min) / (max - min)) * (H - 8) * 0.97]);
const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
const panel = 'rounded-xl border border-line bg-panel p-4';
const chip = { Paid: 'bg-[#14351f] text-ok', Pending: 'bg-[#3a2c0c] text-warn', Failed: 'bg-[#3b1414] text-bad' };
const Metric = ({ label, value, delta, icon }) => (
  <div className={panel}><div className="flex justify-between text-muted">{label}<Icon n={icon} /></div><div className="my-1.5 text-[26px] font-bold">{value}</div><div className="text-xs font-semibold text-ok">▲ {delta}</div></div>
);
const App = () => (
  <div className="flex min-h-screen bg-bg font-sans text-sm text-text">
    <aside className="hidden w-[220px] flex-none flex-col gap-1 border-r border-line bg-panel px-3 py-5 min-[900px]:flex">
      <div className="flex items-center gap-2.5 px-2 pb-5 text-base font-bold"><span className="grid size-8 place-items-center rounded-lg bg-accent"><Icon n="bolt" /></span>{data.brand}</div>
      <nav>{data.nav.map(([i, t], k) => <a key={t} href="#" className={`flex items-center gap-2.5 rounded-lg px-3 py-[9px] no-underline hover:text-white ${k === 0 ? 'bg-[#1b2547] text-white' : 'text-muted'}`}><Icon n={i} />{t}</a>)}</nav>
    </aside>
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-14 items-center justify-between border-b border-line px-4 sm:px-6"><h1 className="m-0 text-lg">Overview</h1><div className="flex items-center gap-2.5"><span className="grid size-8 place-items-center rounded-full bg-accent text-xs font-bold">AL</span>{data.user}</div></header>
      <div className="grid gap-4 p-4 sm:p-6">
        <section className="grid grid-cols-1 gap-4 min-[600px]:grid-cols-2 min-[1100px]:grid-cols-4">{data.metrics.map(([l, v, d, i]) => <Metric key={l} label={l} value={v} delta={d} icon={i} />)}</section>
        <section className={panel}><h2 className="mb-3 text-[15px] font-semibold">Revenue (k$)</h2>
          <svg viewBox="0 0 600 200" width="100%" height="200" preserveAspectRatio="none" role="img" aria-label="Monthly revenue, January to December" className="[&_text]:fill-muted [&_text]:text-[11px]">
            <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6366f1" stopOpacity=".5" /><stop offset="1" stopColor="#6366f1" stopOpacity="0" /></linearGradient></defs>
            <path d={`${line} V${H} H0Z`} fill="url(#g)" /><path d={line} fill="none" stroke="#6366f1" strokeWidth="2" />
            {data.months.map((m, i) => <text key={m} x={Math.min((i * W) / 11, 578)} y="198">{m}</text>)}</svg></section>
        <section className={panel}><h2 className="mb-3 text-[15px] font-semibold">Recent transactions</h2>
          <table className="w-full border-collapse"><thead><tr className="text-left text-muted">{['ID', 'Customer', 'Amount', 'Status'].map((h) => <th key={h} className="border-b border-line py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>{data.tx.map(([id, c, a, s]) => <tr key={id} className="[&>td]:border-b [&>td]:border-line [&>td]:py-2.5 last:[&>td]:border-0"><td>{id}</td><td>{c}</td><td>{a}</td><td><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${chip[s]}`}>{s}</span></td></tr>)}</tbody></table></section>
      </div>
    </div>
  </div>
);
createRoot(document.getElementById('root')).render(<App />);
