import { createRoot } from 'react-dom/client';
const Icon = ({ n, className }) => <svg className={className}><use href={`icons.svg#${n}`} /></svg>;
function StatCard({ title, value, delta, note, icon }) {
  return (
    <div className="w-full max-w-[360px] rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between text-sm text-[#6b7280]"><span>{title}</span><span className="grid size-10 place-items-center rounded-full bg-[#eef2ff] text-[#4f46e5]"><Icon n={icon} className="size-5" /></span></div>
      <div className="mb-3 mt-2 text-[32px] font-bold text-[#111827]">{value}</div>
      <div className="flex items-center gap-2 text-[13px] text-[#6b7280]"><span className="rounded-full bg-[#dcfce7] px-2 py-0.5 text-xs font-semibold text-[#15803d]">▲ {delta}</span><span>{note}</span></div>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<div className="flex justify-center bg-[#f3f4f6] p-6 font-sans"><StatCard title="Total revenue" value="$48,250" delta="+12.8%" note="vs last month" icon="chart" /></div>);
