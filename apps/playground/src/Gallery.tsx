import { useMemo, useState } from 'react';
import { createHost } from '@nextmd/host';
import { NextMDView } from '@nextmd/renderer-react';

/** Component gallery (2.7.2): every cell is real NextMD source rendered by the real runtime + renderer, with its code shown next to it. No mock-ups. */
const THEMES = import.meta.glob('../../../themes/*.nmdtheme', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
// 2.7.3: Custom interfaces (editorial / terminal / saas) and the custom-components demo: real documents under benchmarks/visual/interfaces, rendered as they are.
const CUSTOM = import.meta.glob('../../../benchmarks/visual/interfaces/{custom,components}/*.mdx2', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const themeName = (p: string) => /([\w-]+)\.nmdtheme$/.exec(p)![1]!;
const SECTIONS: [string, string][] = [
  ['Button variants', '@row(gap=3) {\n  @button("Default")\n  @button("Secondary", variant=secondary)\n  @button("Outline", variant=outline)\n  @button("Ghost", variant=ghost)\n  @button("Destructive", variant=danger)\n}'],
  ['Button sizes and states', '@row(gap=3, items=center) {\n  @button("Small", size=sm)\n  @button("Default")\n  @button("Large", size=lg)\n  @iconbutton("plus", label="Add", variant=outline)\n  @button("Disabled", disabled=true)\n  @button("Loading", loading=true)\n}'],
  ['Form controls', '@state a = ""\n@state b = true\n@state c = "pro"\n@column(gap=3, maxw=360) {\n  @input(label="Email", bind=a, placeholder="you@company.com")\n  @select(label="Plan", bind=c, options=["free", "pro", "team"])\n  @checkbox(label="Remember me", bind=b)\n  @switch(label="Notifications", bind=b)\n  @radio(label="Billing", bind=c, options=["free", "pro", "team"])\n}'],
  ['Badges, alerts, progress', '@column(gap=3) {\n  @row(gap=2) {\n    @badge("Default")\n    @badge("Active", color=success)\n    @badge("Paused", color=warning)\n    @badge("Failed", color=danger)\n    @chip("Chip")\n  }\n  @alert.info("Heads up: this is an informational message.")\n  @alert.error("Something went wrong.", title="Error")\n  @progress(value=64, label="Upload")\n}'],
  ['Cards and metrics', '@grid(cols=3, sm.cols=1, gap=3) {\n  @metric("Revenue", "$48,210", trend="+12.4%")\n  @metric("Churn", "1.8%", trend="-0.3%")\n  @card("Card", subtitle="With a subtitle") {\n    Body text.\n  }\n}'],
  ['Tabs and accordion', '@tabs {\n  @tab("Overview") {\n    Overview content.\n  }\n  @tab("Details") {\n    Details content.\n  }\n}\n@accordion("More information") {\n  Hidden until expanded.\n}'],
  ['Menus with rich items', '@dropdown("Account") {\n  @item {\n    @glyph("user", 14)\n    Profile\n    @badge("New")\n  }\n  @item("Sign out")\n}'],
  ['Table with composed cells', '@table {\n  @thead {\n    @tr {\n      @th("Customer")\n      @th("Status")\n      @th("MRR", align=right)\n    }\n  }\n  @tbody {\n    @tr {\n      @td {\n        @row(items=center, gap=2) {\n          @avatar("Olivia Martin", size=24)\n          Olivia Martin\n        }\n      }\n      @td {\n        @badge("Active", color=success)\n      }\n      @td("$299", align=right)\n    }\n  }\n}'],
  ['Charts', '@grid(cols=2, sm.cols=1, gap=4) {\n  @chart.bar("Bar", height=200) {\n    Jan: 12\n    Feb: 18\n    Mar: 9\n    Apr: 22\n  }\n  @chart.line("Line", height=200) {\n    Jan: 12\n    Feb: 18\n    Mar: 15\n    Apr: 24\n  }\n}'],
  ['Slider, range, select, multiselect', '@state q = 40\n@state r = [20, 80]\n@state p = "Pro"\n@state t = ["a"]\n@column(gap=3, maxw=420) {\n  @slider("Volume", bind=q, min=0, max=100)\n  @rangeslider("Price", bind=r, min=0, max=100)\n  @select("Plan", bind=p, options=["Free", "Pro", "Team"])\n  @multiselect("Tags", bind=t, options=["a", "b", "c"])\n}'],
  ['Rich list', '@list {\n  @listitem("Ada Lovelace", description="ada@acme.dev", icon="user") {\n    @badge("Admin")\n  }\n  @listitem("Alan Turing", description="alan@acme.dev", icon="user") {\n    @badge("Member", variant=outline)\n  }\n}'],
  ['Chart axes and log scale', '@grid(cols=2, sm.cols=1, gap=4) {\n  @chart.bar("Linear", height=200, xlabel="Month", ylabel="Units") {\n    Jan: 12\n    Feb: 180\n    Mar: 9\n  }\n  @chart.line("Log scale", height=200, yscale="log", xlabel="Step", ylabel="Value") {\n    1: 10\n    2: 100\n    3: 1000\n    4: 10000\n  }\n}'],
  ['Markdown', '# Heading 1\n\nParagraph with **bold**, *italic*, `code` and a [link](#x).\n\n## Heading 2\n\n> A blockquote.\n\n- One\n- Two\n\n```ts\nconst x = 1;\n```'],
];
export default function Gallery() {
  const [dark, setDark] = useState(false), [density, setDensity] = useState('comfortable'), [theme, setTheme] = useState('default'), [locale, setLocale] = useState('en'), [width, setWidth] = useState(0);
  const nm = useMemo(() => createHost({ security: { profile: 'trusted' } }), []);
  const themeText = theme === 'default' ? '' : (THEMES[Object.keys(THEMES).find((k) => themeName(k) === theme)!] ?? '') + `\n@useTheme(${theme})\n`;
  const prefix = `@theme {\n  density: ${density}\n}\n${themeText}`;
  const sel = 'rounded border border-line bg-surface px-1.5 py-0.5 text-xs';
  return <div className="p-4"><div className="mb-3 flex flex-wrap items-center gap-3 text-xs">
    <label>Scheme <select className={sel} value={dark ? 'dark' : 'light'} onChange={(e) => setDark(e.target.value === 'dark')}><option>light</option><option>dark</option></select></label>
    <label>Density <select className={sel} value={density} onChange={(e) => setDensity(e.target.value)}><option>compact</option><option>comfortable</option><option>spacious</option></select></label>
    <label>Theme <select className={sel} value={theme} onChange={(e) => setTheme(e.target.value)}><option>default</option>{Object.keys(THEMES).map((k) => <option key={k}>{themeName(k)}</option>)}</select></label>
    <label>Locale <select className={sel} value={locale} onChange={(e) => setLocale(e.target.value)}><option>en</option><option>pt-BR</option></select></label>
    <label>Surface <select className={sel} value={width} onChange={(e) => setWidth(+e.target.value)}><option value={0}>auto</option><option value={390}>390</option><option value={768}>768</option></select></label>
  </div>
  <div className="grid gap-4">{SECTIONS.map(([title, src]) => <Cell key={title} title={title} src={src} prefix={prefix} nm={nm} dark={dark} locale={locale} width={width} />)}</div>
  <h2 className="mb-1 mt-6 text-base font-semibold">Custom interfaces: Editorial, Developer/Terminal, Modern SaaS</h2>
  <p className="mb-3 text-xs text-muted">Same product screens, three aesthetic directions, built only with documents and themes. Each document carries its own theme.</p>
  <div className="grid gap-4">{Object.entries(CUSTOM).sort().map(([k, src]) => <Cell key={k} title={/([\w-]+)\.mdx2$/.exec(k)![1]!} src={src} prefix="" nm={nm} dark={dark} locale={locale} width={width} />)}</div></div>;
}
function Cell({ title, src, prefix, nm, dark, locale, width }: { title: string; src: string; prefix: string; nm: ReturnType<typeof createHost>; dark: boolean; locale: string; width: number }) {
  const inst = useMemo(() => { const i = nm.create({ source: prefix + src }); return i; }, [nm, prefix, src]);
  return <section aria-label={title}><h3 className="mb-1 text-sm font-semibold">{title}</h3>
    <div className="grid gap-2 md:grid-cols-2">
      <div className={`${dark ? 'dark' : ''} rounded border border-line p-4`} style={{ background: dark ? '#09090b' : '#fff', maxWidth: width || undefined }}><NextMDView runtime={inst.runtime} colorScheme={dark ? 'dark' : 'light'} lockTheme locale={locale} /></div>
      <pre className="m-0 max-h-56 overflow-auto rounded bg-surface2 p-2 font-mono text-[11px]">{src}</pre>
    </div></section>;
}
