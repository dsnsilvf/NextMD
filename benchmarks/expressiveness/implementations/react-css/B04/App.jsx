import { createRoot } from 'react-dom/client';
const features = [['bolt', 'Instant setup', 'Describe the UI and it renders. No build step.'], ['lock', 'Secure by default', 'Isolated execution, capabilities granted by the host.'], ['chart', 'Built-in analytics', 'Charts and tables that match your theme.']];
const plans = [['Starter', '$0', ['1 project', 'Community support'], false], ['Pro', '$29', ['Unlimited projects', 'Priority support', 'Custom themes'], true], ['Team', '$79', ['Everything in Pro', 'SSO', 'Audit log'], false]];
const faq = [['Can I cancel anytime?', 'Yes. Plans are month to month.'], ['Is there a free plan?', 'Starter is free forever.'], ['Do you offer discounts?', 'Yearly billing saves 20%.'], ['Where is my data stored?', 'In the region you choose.']];
const rows = [['Feature', 'Starter', 'Pro', 'Team'], ['Projects', '1', 'Unlimited', 'Unlimited'], ['Support', 'Community', 'Priority', 'Priority'], ['SSO', '-', '-', 'Included']];
const Icon = ({ n, c = 'i' }) => <svg className={c}><use href={`icons.svg#${n}`} /></svg>;
const Btn = ({ children, ghost, block }) => <a href="#" className={`btn${ghost ? ' ghost' : ''}${block ? ' block' : ''}`}>{children}</a>;
function App() {
  return (
    <>
      <nav><div className="brand"><span className="logo"><Icon n="bolt" /></span>Orbit</div><div className="links">{['Features', 'Pricing', 'FAQ'].map((l) => <a key={l} href={`#${l.toLowerCase()}`}>{l}</a>)}<Btn>Get started</Btn></div></nav>
      <section className="alt hero"><h1>Ship faster with Orbit</h1><p>Interfaces from text, safely. Describe it, review it, ship it.</p><div className="cta"><Btn>Get started</Btn><Btn ghost>Book a demo</Btn></div></section>
      <section id="features"><h2>Features</h2><div className="grid">{features.map(([i, t, d]) => <div className="card" key={t}><div className="ico"><Icon n={i} /></div><h3>{t}</h3><p>{d}</p></div>)}</div></section>
      <section className="alt" id="pricing"><h2>Pricing</h2><div className="grid">{plans.map(([n, p, fs, pop]) => <div className={`card${pop ? ' pop' : ''}`} key={n}><div className="row"><h3>{n}</h3>{pop ? <span className="badge">Popular</span> : null}</div><p className="price">{p}/mo</p>{fs.map((x) => <div className="feat" key={x}><Icon n="check" />{x}</div>)}<Btn ghost={!pop} block>Choose {n}</Btn></div>)}</div>
        <h3 className="center">Compare plans</h3>
        <table><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c) => (i ? <td key={c}>{c}</td> : <th key={c}>{c}</th>))}</tr>)}</tbody></table></section>
      <section id="faq"><h2>FAQ</h2>{faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
      <footer><span>© 2026 Orbit, Inc.</span><div><a href="#privacy">Privacy</a><a href="#terms">Terms</a></div></footer>
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
