import { describe, expect, it } from 'vitest';
import { claudeCli, claudeCliArgs } from '../benchmarks/ai-harness/providers';
describe('claude CLI provider arguments (offline; the CLI is never spawned)', () => {
  it('historical `cli` runs keep their exact arguments', () => { expect(claudeCliArgs('m', false, undefined)).toEqual(['-p', '--output-format', 'json', '--model', 'm', '--tools', '']); expect(claudeCliArgs('m', false, 'high')).toEqual(['-p', '--output-format', 'json', '--model', 'm', '--effort', 'high', '--tools', '']); });
  it('the isolated mode is hermetic: no tools, no MCP, no skills, no project settings, no session', () => {
    const a = claudeCliArgs('m', true, undefined); expect(a).toEqual(expect.arrayContaining(['--tools', '', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence'])); expect(a.slice(a.indexOf('--setting-sources'), a.indexOf('--setting-sources') + 2)).toEqual(['--setting-sources', 'user']);
  });
  it('the provider id records the isolation, so a result file says how the model was called', () => { expect(claudeCli('m').id).toBe('claude-cli:m'); expect(claudeCli('m', { isolate: true }).id).toBe('claude-cli:m:isolated'); });
});
