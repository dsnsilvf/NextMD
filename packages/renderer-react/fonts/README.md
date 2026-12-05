# Geist (optional font, SIL OFL 1.1)

`Geist-latin.woff2` is the **Geist** variable sans (weights 100–900) from Vercel (`vercel/geist-font`, npm `geist@1.9.2`), subset with fonttools to Basic Latin, Latin-1, `œŒıŸ`, general punctuation, `€`, `−`, arrows and the OpenType features `kern liga calt tnum ccmp locl mark mkmk case` (24.7 KiB). License: `OFL-Geist.txt` (must travel with the font). The font is **not** inlined in any JS/CSS bundle and is never fetched from a CDN.

The default theme already lists `"Geist"` first in its font stack, so registering the font under the family name `Geist` is all that is needed.

* **Isolated mode** (the guest CSP forbids URL fonts): the host passes the bytes — `createIsolatedView({ …, config: { …, fonts: [{ family: 'Geist', data: arrayBuffer, weight: '100 900' }] } })`. Host-only option; a document cannot request fonts. Limits: ≤ 4 fonts, ≤ 400 000 bytes each, family `^[A-Za-z][\w .-]{0,39}$`.
* **Trusted / static mode**: ordinary CSS in the host page, e.g. `@font-face { font-family: "Geist"; src: url("/fonts/Geist-latin.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }`.
