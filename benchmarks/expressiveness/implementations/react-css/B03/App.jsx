import { createRoot } from 'react-dom/client';
import './styles.css';
import data from '../../../scenarios/B03/data.json';
const Icon = ({ n }) => <svg className="i"><use href={`icons.svg#${n}`} /></svg>;
const W = 600, H = 180, max = Math.max(...data.revenue), min = Math.min(...data.revenue);
const pts = data.revenue.map((v, i) => [(i * W) / 11, H - 4 - ((v - min) / (max - min)) * (H - 8) * 0.97]);
const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
const Metric = ({ label, value, delta, icon }) => (
  <div className="panel m"><div className="top">{label}<Icon n={icon} /></div><div className="v">{value}</div><div className="d">▲ {delta}</div></div>
);
const Chart = () => (
  <section className="panel"><h2>Revenue (k$)</h2>
    <svg className="chart" viewBox="0 0 600 200" width="100%" height="200" preserveAspectRatio="none" role="img" aria-label="Monthly revenue, January to December">
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6366f1" stopOpacity=".5" /><stop offset="1" stopColor="#6366f1" stopOpacity="0" /></linearGradient></defs>
      <path d={`${line} V${H} H0Z`} fill="url(#g)" /><path d={line} fill="none" stroke="#6366f1" strokeWidth="2" />
      {data.months.map((m, i) => <text key={m} x={Math.min((i * W) / 11, 578)} y="198">{m}</text>)}
    </svg></section>
);
const App = () => (
  <div style={{ display: 'flex', minHeight: '100vh' }}>
    <aside>
      <div className="brand"><span className="logo"><Icon n="bolt" /></span>{data.brand}</div>
      <nav>{data.nav.map(([i, t], k) => <a key={t} className={k === 0 ? 'on' : ''} href="#"><Icon n={i} />{t}</a>)}</nav>
    </aside>
    <div className="main">
      <header><h1>Overview</h1><div className="user"><span className="av">AL</span>{data.user}</div></header>
      <div className="content">
        <section className="cards">{data.metrics.map(([l, v, d, i]) => <Metric key={l} label={l} value={v} delta={d} icon={i} />)}</section>
        <Chart />
        <section className="panel"><h2>Recent transactions</h2>
          <table><thead><tr><th>ID</th><th>Customer</th><th>Amount</th><th>Status</th></tr></thead>
            <tbody>{data.tx.map(([id, c, a, s]) => <tr key={id}><td>{id}</td><td>{c}</td><td>{a}</td><td><span className={`chip ${s}`}>{s}</span></td></tr>)}</tbody></table></section>
      </div>
    </div>
  </div>
);
createRoot(document.getElementById('root')).render(<App />);
