import { createRoot } from 'react-dom/client';
import './styles.css';
const Icon = ({ n }) => <svg className="ic"><use href={`icons.svg#${n}`} /></svg>;
function StatCard({ title, value, delta, note, icon }) {
  return (
    <div className="card">
      <div className="head"><span>{title}</span><span className="chip"><Icon n={icon} /></span></div>
      <div className="value">{value}</div>
      <div className="foot"><span className="pill">▲ {delta}</span><span>{note}</span></div>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<div className="page"><StatCard title="Total revenue" value="$48,250" delta="+12.8%" note="vs last month" icon="chart" /></div>);
