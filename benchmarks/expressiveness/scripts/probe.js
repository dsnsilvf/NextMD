(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0; };
  const all = [...document.querySelectorAll('body *')].filter(vis);
  const text = (document.body.innerText || '').replace(/\s+/g, ' ').trim();
  const colors = new Set(); const fonts = new Set();
  for (const e of all) { const s = getComputedStyle(e); if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { colors.add(s.color); fonts.add(s.fontSize + '/' + s.fontWeight); } if (s.backgroundColor !== 'rgba(0, 0, 0, 0)') colors.add('bg:' + s.backgroundColor); }
  const doc = document.documentElement;
  return { text, elements: all.length, interactive: all.filter((e) => e.matches('a[href],button,input,select,textarea,[role=button],[tabindex]')).length, svgs: all.filter((e) => e.tagName.toLowerCase() === 'svg').length, scrollW: doc.scrollWidth, scrollH: doc.scrollHeight, colors: [...colors].sort(), fonts: [...fonts].sort() };
})()
