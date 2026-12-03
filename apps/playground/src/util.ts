import { splitTopLevel } from '@nextmd/parser';
import type { Document, Node } from '@nextmd/core';

/** ≈ tokens (chars / 4). A rough estimate, not a real tokenizer. */
export const estTokens = (s: string) => Math.ceil(s.length / 4);

/** Sets `token: value` inside the top-level `@theme` block (creating the block if needed). */
export function setThemeToken(source: string, key: string, value: string | number): string {
  const lines = source.split('\n');
  const at = lines.findIndex((l) => l.trim() === '@theme' && !l.startsWith(' '));
  const entry = `  ${key}: ${value}`;
  if (at < 0) {
    const pragma = lines[0]?.startsWith('@nextmd') ? 1 : 0;
    lines.splice(pragma, 0, '@theme', entry, '');
    return lines.join('\n');
  }
  let end = at + 1;
  while (end < lines.length && (lines[end]!.startsWith(' ') || lines[end]!.trim() === '') && !(lines[end]!.trim() === '' && !(lines[end + 1] ?? '').startsWith(' '))) end++;
  for (let i = at + 1; i < end; i++) if (lines[i]!.trim().startsWith(key + ':')) { lines[i] = entry; return lines.join('\n'); }
  lines.splice(at + 1, 0, entry);
  return lines.join('\n');
}

export function listIds(doc: Document): string[] {
  const ids: string[] = [];
  const walk = (ns: Node[]) => ns.forEach((n) => {
    if (n.type === 'Element') { const a = n.args.find((x) => x.name === 'id'); if (a?.value.type === 'Literal' && typeof a.value.value === 'string') ids.push(a.value.value); walk(n.children); }
    else if (n.type === 'If') n.branches.forEach((b) => walk(b.children));
    else if (n.type === 'For' || n.type === 'Component') walk(n.children);
  });
  walk(doc.children);
  return ids;
}
export function listModules(source: string): { name: string; line: number }[] {
  const { lines, blocks } = splitTopLevel(source);
  void lines;
  return blocks.filter((b) => b.kind === 'module' || b.kind === 'main').map((b) => ({ name: b.kind === 'main' ? '@main' : b.name!, line: b.start + 1 }));
}
