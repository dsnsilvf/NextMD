import MarkdownIt from 'markdown-it';
import { checkUrl, type ResourcePolicy } from '@nextmd/core';
import type { ResourceManager } from '@nextmd/runtime';

/** CommonMark (+ GFM tables/strikethrough) via markdown-it. Raw HTML is disabled; URLs are validated against the resource policy. */
const md = new MarkdownIt({ html: false, linkify: false, typographer: false });
const defaultLink = md.renderer.rules.link_open;
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const t = tokens[idx]!;
  const check = checkUrl(String(t.attrGet('href') ?? ''), 'link', (env as { policy: ResourcePolicy }).policy);
  if (!check.ok) { t.attrSet('href', '#'); t.attrSet('data-blocked', 'true'); }
  t.attrSet('rel', 'noopener noreferrer nofollow'); t.attrSet('target', '_blank');
  return defaultLink ? defaultLink(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options);
};
md.renderer.rules.image = (tokens, idx, _o, env) => {
  const t = tokens[idx]!;
  const alt = md.utils.escapeHtml(t.content);
  const e = env as { policy: ResourcePolicy; res?: ResourceManager };
  const check = checkUrl(String(t.attrGet('src') ?? ''), 'media', e.policy);
  if (!check.ok) return `<span class="nmd-blocked" title="${md.utils.escapeHtml(check.reason)}">[image blocked: ${alt}]</span>`;
  // attachment:// / asset:// resolve synchronously only when the host resolver answers synchronously
  const r = e.res ? e.res.peek(check.url, 'image') : { status: 'ready' as const, url: check.url };
  const tag = `data-nmd-res="${md.utils.escapeHtml(check.url)}"`;
  return r.status === 'ready' ? `<img ${tag} src="${md.utils.escapeHtml(r.url)}" alt="${alt}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<span class="nmd-blocked" ${r.status === 'pending' ? tag : ''}>[image ${r.status === 'pending' ? 'loading' : 'unavailable'}: ${alt}]</span>`;
};
export function renderMarkdown(source: string, policy: ResourcePolicy, res?: ResourceManager): string { return md.render(source, { policy, res }); }
