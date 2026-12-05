"""Builds before/after strips (light | dark) for the components fixed in 2.7.3. Usage: python3 compare-before-after.py <beforeDir> <afterDir> <outDir>"""
import os, sys
from PIL import Image, ImageDraw
b, a, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
NAMES = ['Forms__input', 'Forms__slider', 'Controls__rangeslider', 'Forms__select', 'Controls__combobox', 'Controls__multiselect', 'Buttons__segmented', 'Visualization__chart.pie', 'Visualization__chart.heatmap', 'Data__timeline']
for n in NAMES:
    cells = []
    for tag, d in (('before', b), ('after', a)):
        for sch in ('light', 'dark'):
            p = os.path.join(d, f'{n}__{sch}.png')
            if os.path.exists(p): cells.append((f'{tag} · {sch}', Image.open(p).convert('RGB')))
    if len(cells) < 4: continue
    w, h = cells[0][1].size; sheet = Image.new('RGB', (w * 2 + 10, (h + 20) * 2 + 10), '#777'); dr = ImageDraw.Draw(sheet)
    for i, (lab, im) in enumerate(cells):
        x, y = (i % 2) * (w + 10), (i // 2) * (h + 30); dr.text((x + 4, y + 4), f'{n}  {lab}', fill='white'); sheet.paste(im, (x, y + 20))
    sheet.save(os.path.join(out, f'{n}.png'))
print('ok')
