// @vitest-environment happy-dom
/** Phase 2.7.6.2.5 (D9): what the documentation says about @form is true — through real interactions (typing, Enter, clicks), not static rendering — and the traps that used to fail silently are diagnosed. */
import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { act, cleanup, mountDoc } from './helpers/dom';

afterEach(cleanup);
const st = (inst: any) => inst.runtime.snapshot().state;
const diags = (inst: any) => [...inst.diagnostics, ...inst.runtime.render().diagnostics];
const codes = (inst: any) => diags(inst).map((d: any) => `${d.severity}:${d.code}`);
const btn = (n: string) => screen.queryByRole('button', { name: n }) as HTMLButtonElement | null;

describe('D9 — default labels are Portuguese, so the documentation must say so and never teach them as English', () => {
  it('behaviour (compatible, unchanged): default labels Enviar/Limpar; explicit labels win', () => {
    mountDoc('@state n = 0\n@form(submit=n++, reset=n = 0) {\n  @input("x", bind=n)\n}');
    expect(btn('Enviar')).toBeTruthy(); expect(btn('Limpar')).toBeTruthy(); cleanup();
    mountDoc('@state n = 0\n@form(submit=n++, reset=n = 0, submitText="Save", resetText="Clear") {\n  @input("x", bind=n)\n}');
    expect(btn('Save')).toBeTruthy(); expect(btn('Clear')).toBeTruthy(); expect(btn('Enviar')).toBeNull();
  });
  it('the English references no longer show Portuguese defaults in the signature and state the rule instead', () => {
    for (const f of ['docs/ai/v2/core.txt', 'docs/ai/v2/complete.txt', 'docs/ai/v2/modules/forms.txt']) {
      const t = readFileSync(f, 'utf8'); const sig = t.split('\n').find((l) => l.startsWith('- @form('))!;
      expect(sig, f).not.toMatch(/Enviar|Limpar/); expect(sig, f).toContain('submitText=');
    }
    expect(readFileSync('docs/ai/v2/core.txt', 'utf8')).toMatch(/labels default to Portuguese, so always set `submitText`\/`resetText`/);
    expect(readFileSync('docs/ai/v2/modules/forms.txt', 'utf8')).toContain('default to Portuguese ("Enviar"/"Limpar")');
  });
});

describe('@form behaviour exactly as documented', () => {
  it('submit by button and by Enter; valid gates both; the reason is shown through error=', async () => {
    const { inst } = mountDoc('@state name = ""\n@state sent = 0\n@form(submit=sent++, valid=len(name) > 1, submitText="Save") {\n  @input("Name", bind=name, error=len(name) == 1 ? "Too short" : "")\n}');
    const box = screen.getByRole('textbox');
    expect(btn('Save')!.disabled).toBe(true);
    await userEvent.type(box, 'a{Enter}'); expect(st(inst).sent).toBe(0); expect(screen.getByText('Too short')).toBeTruthy();
    await userEvent.type(box, 'b'); expect(btn('Save')!.disabled).toBe(false);
    await userEvent.type(box, '{Enter}'); expect(st(inst).sent).toBe(1);
    await userEvent.click(btn('Save')!); expect(st(inst).sent).toBe(2);
  });
  it('the module example (submit=name = "") submits and clears the field', async () => {
    const { inst } = mountDoc('@state name = ""\n@state plan = "Free"\n@form(submit=name = "", valid=len(name) > 1, submitText="Save") {\n  @input("Name", bind=name, required=true, error=len(name) == 1 ? "Too short" : "")\n  @select("Plan", bind=plan, options=["Free", "Pro"])\n}');
    await userEvent.type(screen.getByRole('textbox'), 'Ana'); await userEvent.click(btn('Save')!);
    expect(st(inst).name).toBe(''); expect(btn('Save')!.disabled).toBe(true);
  });
  it('required=true only marks the field (aria-required + asterisk): an empty required field still submits unless valid= says otherwise', async () => {
    const { inst, root } = mountDoc('@state s = ""\n@state n = 0\n@form(submit=n++, submitText="Go") {\n  @input("Name", bind=s, required=true)\n}');
    expect(screen.getByRole('textbox').getAttribute('aria-required')).toBe('true'); expect(root.textContent).toContain('*');
    await userEvent.click(btn('Go')!); expect(st(inst).n).toBe(1);
    expect(codes(inst)).toContain('info:required-not-enforced'); cleanup();
    const g = mountDoc('@state s = ""\n@state n = 0\n@form(submit=n++, valid=len(s) > 0, submitText="Go") {\n  @input("Name", bind=s, required=true)\n}');
    expect(btn('Go')!.disabled).toBe(true); expect(codes(g.inst)).not.toContain('info:required-not-enforced');
  });
  it('a plain @button inside a form runs its own click and never submits; Enter submits once', async () => {
    const { inst } = mountDoc('@state n = 0\n@state m = 0\n@form(submit=m++, submitText="Go") {\n  @input("x", bind=n)\n  @button("Plain", click=n++)\n}');
    await userEvent.click(btn('Plain')!); expect(st(inst)).toMatchObject({ n: 1, m: 0 });
    await userEvent.type(screen.getByRole('textbox'), '{Enter}'); expect(st(inst).m).toBe(1);
  });
  it('disabled=true disables fields, buttons inside and submission; loading=true blocks until the request answers', async () => {
    const { inst } = mountDoc('@state n = 0\n@state off = true\n@form(submit=n++, disabled=off, submitText="Go") {\n  @input("x", bind=n)\n  @button("Plain", click=n += 10)\n}');
    expect(btn('Go')!.disabled).toBe(true); expect(btn('Plain')!.disabled).toBe(true); expect((screen.getByRole('textbox') as HTMLInputElement).disabled).toBe(true);
    await userEvent.click(btn('Plain')!); expect(st(inst).n).toBe(0); cleanup();
    const { inst: i2, events } = mountDoc('@state r = idle()\n@form(submit=emit("go", {}, "r"), loading=busy(r), submitText="Go") {\n  @input("x", bind=r.data)\n}');
    await userEvent.type(screen.getByRole('textbox'), '{Enter}'); expect(events).toHaveLength(1);
    await userEvent.type(screen.getByRole('textbox'), '{Enter}'); expect(events).toHaveLength(1);   // still pending
    act(() => { i2.respond(events[0]!.requestId, { data: 1 }); }); expect(btn('Go')!.disabled).toBe(false);
  });
  it('reset runs the reset action (state), the button exists only with reset=', async () => {
    const { inst } = mountDoc('@state s = "a"\n@form(reset=[s = ""], resetText="Clear") {\n  @input("x", bind=s)\n}');
    expect(btn('Go')).toBeNull(); expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
    await userEvent.click(btn('Clear')!); expect(st(inst).s).toBe('');
  });
  it('input types are enumerated and a wrong one is an error with the fix', () => {
    const { inst } = mountDoc('@state s = ""\n@input("x", bind=s, type="emailx")');
    expect(diags(inst).some((d: any) => d.code === 'invalid-value' && /email/.test(d.hint ?? ''))).toBe(true);
  });
});

describe('silent @form traps are now diagnosed', () => {
  it('submitText / resetText without submit / reset: the button never exists', () => {
    const a = mountDoc('@state n = 0\n@form(submitText="Go", resetText="Clear") {\n  @input("x", bind=n)\n}');
    const d = diags(a.inst).filter((x: any) => x.code === 'form-no-action');
    expect(d.map((x: any) => x.message)).toEqual([expect.stringContaining('"submitText" has no effect'), expect.stringContaining('"resetText" has no effect')]);
    expect(d[0].hint).toContain('submit=');
  });
  it('valid / loading without submit are reported (info); with submit they are silent', () => {
    expect(codes(mountDoc('@state n = 0\n@form(valid=n > 0) {\n  @input("x", bind=n)\n}').inst)).toContain('info:form-no-action'); cleanup();
    expect(codes(mountDoc('@state n = 0\n@form(submit=n++, valid=n > 0) {\n  @input("x", bind=n)\n}').inst).filter((c) => c.includes('form-no-action'))).toEqual([]);
  });
  it('a nested @form is a warning pointing to the fix (it used to double-submit silently)', () => {
    const { inst } = mountDoc('@state n = 0\n@form(submit=n++) {\n  @form(submit=n += 5) {\n    @input("x", bind=n)\n  }\n}');
    const d = diags(inst).find((x: any) => x.code === 'nested-form'); expect(d.severity).toBe('warning'); expect(d.hint).toContain('@column');
  });
  it('documented forms examples stay free of errors and warnings', () => {
    for (const f of ['docs/ai/v2/modules/forms.txt', 'docs/ai/v2/core.txt']) for (const m of readFileSync(f, 'utf8').matchAll(/```mdx2\n([\s\S]*?)```/g)) {
      const { inst } = mountDoc(m[1]!); expect(diags(inst).filter((d: any) => d.severity !== 'info').map((d: any) => d.code), f).toEqual([]); cleanup();
    }
  });
});
