"""Builds contact sheets (name | light | dark) per category from audit-sheets output. Usage: python3 audit-contact.py <dir>"""
import json, sys, os
from PIL import Image, ImageDraw
d = sys.argv[1]; man = json.load(open(os.path.join(d, 'manifest.json')))
cats = {}
for m in man: cats.setdefault(m['category'], []).append(m['name'])
for cat, names in cats.items():
    per = 4
    for k in range(0, len(names), per):
        chunk = names[k:k+per]; cw, ch = 520, 360
        sheet = Image.new('RGB', (cw*2+30, (ch+22)*len(chunk)), '#777'); dr = ImageDraw.Draw(sheet)
        for i, n in enumerate(chunk):
            y = i*(ch+22); dr.text((6, y+5), f'{cat} / @{n}', fill='white')
            for j, sch in enumerate(['light', 'dark']):
                p = os.path.join(d, f"{cat}__{n.replace('/', '_')}__{sch}.png".replace(' ', '_'))
                p = os.path.join(d, f"{cat}__" + ''.join(c if (c.isalnum() or c in '.-_') else '_' for c in n) + f"__{sch}.png")
                if os.path.exists(p): sheet.paste(Image.open(p).convert('RGB'), (j*(cw+30), y+22))
        sheet.save(os.path.join(d, f"sheet-{cat}-{k//per+1}.png"))
print('sheets ok')
