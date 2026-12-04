import { splitTopLevel } from './stream';

/**
 * Physical files and virtual modules share one model: `components/metric.mdx2` ⇄ `@module components.metric`.
 * `main.mdx2` ⇄ `@main`. Bundling is purely textual, so it preserves behavior by construction.
 */
export interface BundleMap { file: string; start: number; end: number } // 1-based inclusive line range in the bundled source
export interface BundleResult { source: string; map: BundleMap[]; problems: string[] }
const SEG = /^[A-Za-z_]\w*$/;
export const moduleNameOf = (path: string): string | null => {
  const segs = path.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\.mdx2$/, '').split('/');
  return segs.every((s) => SEG.test(s)) ? segs.join('.') : null;
};

export function bundleProject(files: Record<string, string>, entry = 'main.mdx2'): BundleResult {
  const problems: string[] = [];
  const out: string[] = [];
  const map: BundleMap[] = [];
  const indent = (text: string) => text.replace(/\r\n/g, '\n').split('\n').map((l) => (l.trim() ? '  ' + l : '')).join('\n').replace(/\n+$/, '');
  const add = (header: string, body: string, file: string) => {
    const lines = [`${header} {`, ...(body.trim() ? indent(body).split('\n') : []), '}'];
    map.push({ file, start: out.length + 1, end: out.length + lines.length });
    out.push(...lines, '');
  };
  for (const path of Object.keys(files).sort()) {
    if (path === entry) continue;
    if (!path.endsWith('.mdx2')) { problems.push(`Skipped non-.mdx2 file "${path}"`); continue; }
    const name = moduleNameOf(path);
    if (!name) { problems.push(`"${path}" cannot become a module name (use letters, digits and _ in each path segment)`); continue; }
    if (splitTopLevel(files[path]!).blocks.some((b) => b.kind !== 'other' || false) ) problems.push(`"${path}" declares @module/@main itself; physical files are modules already`);
    add(`@module ${name}`, files[path]!, path);
  }
  if (files[entry] !== undefined) add('@main', files[entry]!, entry);
  else problems.push(`Entry file "${entry}" not found`);
  return { source: out.join('\n'), map, problems };
}

/** Inverse of bundling. A document without modules becomes a single `main.mdx2`. */
export function unpackBundle(source: string): Record<string, string> {
  const { lines, blocks } = splitTopLevel(source);
  const files: Record<string, string> = {};
  const dedent = (text: string) => {
    const ls = text.replace(/\r\n/g, '\n').split('\n');
    const min = Math.min(...ls.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length), Infinity);
    const n = Number.isFinite(min) ? min : 0;
    return ls.map((l) => l.slice(Math.min(n, l.length - l.trimStart().length))).join('\n').replace(/^\n+|\n+$/g, '');
  };
  const main: string[] = [];
  for (const b of blocks) {
    if (b.kind === 'module' && b.name) files[b.name.replace(/\./g, '/') + '.mdx2'] = dedent(source.slice(b.body![0], b.body![1])) + '\n';
    else if (b.kind === 'main') main.push(dedent(source.slice(b.body![0], b.body![1])));
    else main.push(lines.slice(b.start, b.end).join('\n'));
  }
  const m = main.filter((x) => x.trim()).join('\n\n');
  if (m || !Object.keys(files).length) files['main.mdx2'] = m + '\n';
  return files;
}
/** Maps a line of the bundled source back to its physical file and line. */
export function mapLine(map: BundleMap[], line: number): { file: string; line: number } | null {
  const m = map.find((x) => line >= x.start && line <= x.end);
  return m ? { file: m.file, line: Math.max(1, line - m.start) } : null;
}
