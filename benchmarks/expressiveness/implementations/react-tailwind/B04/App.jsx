import { createRoot } from 'react-dom/client';
const features = [['bolt', 'Instant setup', 'Describe the UI and it renders. No build step.'], ['lock', 'Secure by default', 'Isolated execution, capabilities granted by the host.'], ['chart', 'Built-in analytics', 'Charts and tables that match your theme.']];
const plans = [['Starter', '$0', ['1 project', 'Community support'], false], ['Pro', '$29', ['Unlimited projects', 'Priority support', 'Custom themes'], true], ['Team', '$79', ['Everything in Pro', 'SSO', 'Audit log'], false]];
const faq = [['Can I cancel anytime?', 'Yes. Plans are month to month.'], ['Is there a free plan?', 'Starter is free forever.'], ['Do you offer discounts?', 'Yearly billing saves 20%.'], ['Where is my data stored?', 'In the region you choose.']];
const rows = [['Feature', 'Starter', 'Pro', 'Team'], ['Projects', '1', 'Unlimited', 'Unlimited'], ['Support', 'Community', 'Priority', 'Priority'], ['SSO', '-', '-', 'Included']];
const Icon = ({ n, c = 'size-5 flex-none' }) => <svg className={c}><use href={`icons.svg#${n}`} /></svg>;
const Btn = ({ children, ghost, block }) => <a href="#" className={`inline-block rounded-[10px] border px-4 py-2 font-medium no-underline ${ghost ? 'border-indigo-200 bg-transparent text-accent' : 'border-accent bg-accent text-white'} ${block ? 'block w-full text-center' : ''}`}>{children}</a>;
const Card = ({ pop, children }) => <div className={`flex flex-col gap-2 rounded-2xl border bg-white p-6 ${pop ? 'border-accent' : 'border-line'}`}>{children}</div>;
const grid = 'mx-auto grid max-w-[1040px] grid-cols-1 gap-4 min-[1025px]:grid-cols-3';
const H2 = ({ children }) => <h2 className="mb-6 text-center text-[28px] font-bold">{children}</h2>;
function App() {
  return (
    <div className="bg-white font-sans text-[15px] leading-normal text-text">
      <nav className="flex items-center justify-between border-b border-line px-6 py-4">
        <div className="flex items-center gap-2 text-lg font-bold"><span className="grid size-7 place-items-center rounded-lg bg-accent text-white"><Icon n="bolt" /></span>Orbit</div>
        <div className="flex items-center gap-5">{['Features', 'Pricing', 'FAQ'].map((l) => <a key={l} href={`#${l.toLowerCase()}`} className="hidden no-underline min-[641px]:inline">{l}</a>)}<Btn>Get started</Btn></div>
      </nav>
      <section className="bg-alt px-6 py-14 text-center"><h1 className="mb-3 text-[32px] font-bold min-[641px]:text-[44px]">Ship faster with Orbit</h1><p className="m-0 text-lg text-muted">Interfaces from text, safely. Describe it, review it, ship it.</p><div className="mt-5 flex justify-center gap-3"><Btn>Get started</Btn><Btn ghost>Book a demo</Btn></div></section>
      <section id="features" className="px-6 py-14"><H2>Features</H2><div className={grid}>{features.map(([i, t, d]) => <Card key={t}><div className="grid size-10 place-items-center rounded-[10px] bg-indigo-50 text-accent"><Icon n={i} /></div><h3 className="m-0 text-lg">{t}</h3><p className="m-0 text-muted">{d}</p></Card>)}</div></section>
      <section id="pricing" className="bg-alt px-6 py-14"><H2>Pricing</H2><div className={grid}>{plans.map(([n, p, fs, pop]) => <Card key={n} pop={pop}><div className="flex items-center justify-between"><h3 className="m-0 text-lg">{n}</h3>{pop ? <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs text-accent">Popular</span> : null}</div><p className="m-0 text-[32px] font-bold">{p}/mo</p>{fs.map((x) => <div key={x} className="flex items-center gap-2 text-muted"><Icon n="check" c="size-5 flex-none text-ok" />{x}</div>)}<Btn ghost={!pop} block>Choose {n}</Btn></Card>)}</div>
        <h3 className="mt-8 text-center text-lg">Compare plans</h3>
        <table className="mx-auto my-3 w-full max-w-[1040px] border-collapse text-left"><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c) => (i ? <td key={c} className="border-b border-line p-2.5">{c}</td> : <th key={c} className="border-b border-line p-2.5">{c}</th>))}</tr>)}</tbody></table></section>
      <section id="faq" className="px-6 py-14"><H2>FAQ</H2>{faq.map(([q, a]) => <details key={q} className="mx-auto mb-2 max-w-[720px] rounded-xl border border-line bg-white px-4 py-3"><summary className="cursor-pointer font-semibold">{q}</summary><p className="m-0 text-muted">{a}</p></details>)}</section>
      <footer className="flex justify-between border-t border-line p-6 text-muted"><span>© 2026 Orbit, Inc.</span><div className="flex gap-4"><a href="#privacy" className="no-underline">Privacy</a><a href="#terms" className="no-underline">Terms</a></div></footer>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
