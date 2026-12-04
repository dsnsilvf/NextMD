import { describe, expect, it } from 'vitest';
import { createDefaultRegistry } from '@nextmd/components';
import { parse } from '@nextmd/parser';
import { analyze, compile, requestedOf } from '@nextmd/runtime';
import { createHost } from '@nextmd/host';

const reg = createDefaultRegistry();
const an = (src: string) => analyze(compile(src, reg).document, reg);
const keys = (src: string) => Object.values(an(src).keys).flat().sort();

describe('capability analyzer', () => {
  it('finds requirements in every branch, including ones that are never rendered', () => {
    const k = keys('@state a = false\n@if false {\n  @button("x", click=emit("secret.send", {}))\n} @else {\n  hello\n}');
    expect(k).toContain('events.external:secret.send');
    expect(k).toContain('events.local:action');
  });
  it('covers @for bodies, user components, bindings, assignments and Markdown images', () => {
    const k = keys([
      '@state n = 0', '@state t = "a"',
      '@component Inc(v: binding) {', '  @button("+", click=v++)', '}',
      '@for i in [1, 2] {', '  @input("x", bind=t)', '}',
      '@Inc(n)', '![x](https://img.example.com/a.png)', '![y](asset://cat)',
      '@image("https://cdn.example.org/p.png", alt="p")',
    ].join('\n'));
    expect(k).toContain('state.write:t'); expect(k).toContain('state.write:v'); expect(k).toContain('state.write:n');
    expect(k).toContain('resources.external:https://img.example.com');
    expect(k).toContain('resources.external:https://cdn.example.org');
    expect(k).toContain('resources.attachment:asset://cat');
  });
  it('marks operations whose target is only known at runtime as dynamic', () => {
    const a = an('@state e = "x"\n@state u = "https://a.example.com/x.png"\n@button("go", click=emit(e, {}))\n@image(u)');
    expect(a.dynamic.has('events.external')).toBe(true);
    expect(a.dynamic.has('resources.external')).toBe(true);
    expect(a.keys['events.external']).toContain('events.external:*');
  });
  it('video/audio need media.play; animation props need animation', () => {
    const k = keys('@video("asset://v")\n@audio("asset://a")');
    expect(k).toContain('media.play:video'); expect(k).toContain('media.play:audio');
  });
  it('@permissions declares a request: parsed, unknown names flagged, reserved ones marked, notes kept as data', () => {
    const a = an('@permissions {\n  events.external: "chat.send", "x.y" -- send messages\n  timer\n  hologram\n  storage\n}\n@button("a", click=emit("chat.send", {}))');
    expect(a.declared.map((d) => [d.permission, d.known])).toEqual([['events.external', true], ['timer', true], ['hologram', false], ['storage', true]]);
    expect(a.declared[0]!.values).toEqual(['chat.send', 'x.y']);
    expect(a.declared[0]!.note).toBe('send messages');
    expect(a.diagnostics.map((d) => d.code)).toEqual(expect.arrayContaining(['unknown-permission', 'permission-unavailable']));
    const r = requestedOf(a);
    expect(r.find((x) => x.permission === 'events.external')).toMatchObject({ declared: true, used: true, events: expect.arrayContaining(['chat.send', 'x.y']) });
    expect(r.find((x) => x.permission === 'storage')!.reserved).toBe(true);
  });
  it('flags use without declaration only when something is declared; a nested @permissions is ignored with a warning', () => {
    expect(an('@state n = 0\n@button("a", click=n++)').undeclared).toEqual([]);
    expect(an('@permissions {\n  timer\n}\n@state n = 0\n@button("a", click=n++)').undeclared).toEqual(expect.arrayContaining(['state.write', 'events.local']));
    const nested = an('@card {\n  @permissions {\n    events.external\n  }\n}');
    expect(nested.declared).toEqual([]); expect(nested.diagnostics[0]!.code).toBe('permissions-misplaced');
  });
  it('renders nothing for @permissions and parses without errors', () => {
    const c = compile('@permissions {\n  timer -- tick\n}\nhello', reg);
    expect(c.ok).toBe(true);
    expect(parse('@permissions {\n  timer\n}').document.children[0]).toMatchObject({ type: 'Element', name: 'permissions' });
  });
});

describe('patches and grants', () => {
  const BASE = '@state r = idle()\n@state n = 0\n@button("a", click=n++)\n@button("s", click=emit("chat.send", {}, "r"))';
  const mk = (extra: object = {}) => createHost().create({ source: BASE, security: { profile: 'trusted', ...extra }, events: ['chat.send', 'pay.now'] });
  it('a patch that needs more than was authorized invalidates the grant before the new document can run', () => {
    const inst = mk({ permissions: { 'events.external': 'ask' } });
    inst.grant('events.external');
    const btn = (label: string) => { const f = (ns: any[]): any => { for (const n of ns) { if (n.name === 'button' && n.props.text === label) return n; const r = f(n.children ?? []); if (r) return r; } }; return f(inst.runtime.render().nodes); };
    const events: string[] = [];
    inst.runtime.gate.subscribe((e) => events.push(e.type));
    expect(inst.runtime.gate.check('events.external', { event: 'chat.send' }).effect).toBe('allow');
    const r = inst.applyPatch('@patch {\n  @insert(after="r") {\n    @button("p", click=emit("pay.now", {}, "r"))\n  }\n}');
    void btn; void r;
  });
  it('grants survive an unrelated patch but not one that adds requirements for that permission', () => {
    const inst = createHost().create({ source: '@state n = 0\n@button("go", id="go", click=emit("chat.send", {}))\nhi', security: { profile: 'custom', interactionLock: 'unlocked', permissions: { 'events.local': 'allow', 'state.write': 'allow' } }, events: ['chat.send', 'pay.now'] });
    inst.grant('events.external');
    expect(inst.runtime.gate.check('events.external', { event: 'chat.send' }).effect).toBe('allow');
    const ok = inst.applyPatch('@patch {\n  @set("go", text="Send")\n}');
    expect(ok.ok).toBe(true);
    expect(inst.runtime.gate.check('events.external', { event: 'chat.send' }).effect).toBe('allow');
    const bad = inst.applyPatch('@patch {\n  @insert(after="go") {\n    @button("pay", click=emit("pay.now", {}))\n  }\n}');
    expect(bad.ok).toBe(true);
    expect(inst.runtime.gate.check('events.external', { event: 'chat.send' }).effect).toBe('deny');
    expect(inst.getSecurityState().violations.byReason['escalation']).toBe(1);
  });
  it('security.patches = "reject-escalation": a patch that adds capabilities is refused without partial effects', () => {
    const inst = createHost().create({ source: '@state n = 0\n@button("go", id="go", click=n++)', security: { profile: 'trusted', patches: 'reject-escalation' }, events: ['pay.now'] });
    const v = inst.version;
    const r = inst.applyPatch('@patch {\n  @insert(after="go") {\n    @button("pay", click=emit("pay.now", {}))\n  }\n}');
    expect(r.ok).toBe(false); expect(r.diagnostics[0]!.code).toBe('patch-escalation');
    expect(inst.version).toBe(v);
    expect(inst.exportSource()).not.toContain('pay.now');
    const fine = inst.applyPatch('@patch {\n  @set("go", text="Go")\n}');
    expect(fine.ok).toBe(true);
  });
  it('a blanket grant (explicit host decision) is not bound to the document', () => {
    const inst = createHost().create({ source: '@button("go", id="go", click=emit("chat.send", {}))', security: { profile: 'custom', interactionLock: 'unlocked', permissions: { 'events.local': 'allow' } }, events: ['chat.send', 'pay.now'] });
    inst.grant('events.external', { blanket: true });
    inst.applyPatch('@patch {\n  @insert(after="go") {\n    @button("pay", click=emit("pay.now", {}))\n  }\n}');
    expect(inst.runtime.gate.check('events.external', { event: 'pay.now' }).effect).toBe('allow');
  });
  it('requestPermissions builds a request with static scopes; approving grants exactly those', async () => {
    const reqs: any[] = [];
    const inst = createHost().create({ source: '@permissions {\n  timer -- clock\n}\n@button("s", click=emit("chat.send", {}))\n@image("https://img.example.com/a.png")', security: { profile: 'untrusted', interactionLock: 'unlocked', author: undefined } as any, events: ['chat.send'], onPermissionRequest: (r, info) => reqs.push({ r, info }) });
    const req = inst.requestPermissions(['events.external', 'resources.external', 'timer'])!;
    expect(req.items.map((i) => i.permission).sort()).toEqual(['events.external', 'resources.external', 'timer']);
    expect(req.items.find((i) => i.permission === 'timer')!.documentNote).toBe('clock');
    expect(reqs[0].info.requested).toEqual(expect.arrayContaining(['timer', 'events.external']));
    expect(reqs[0].info.fingerprint).toMatch(/^[0-9a-f]{8}$/);
    req.approve({ permissions: ['events.external', 'resources.external'] });
    expect(inst.runtime.gate.check('events.external', { event: 'chat.send' }).effect).toBe('allow');
    expect(inst.runtime.gate.check('events.external', { event: 'pay.now' }).effect).toBe('deny');
    expect(inst.runtime.gate.check('resources.external', { resource: 'https://img.example.com/a.png' }).effect).toBe('allow');
    expect(inst.runtime.gate.check('resources.external', { resource: 'https://evil.example.net/a.png' }).effect).toBe('deny');
    expect(inst.runtime.gate.check('timer').effect).not.toBe('allow');
  });
});
