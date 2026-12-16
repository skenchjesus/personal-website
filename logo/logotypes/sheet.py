"""Lays the pictures out on one sheet. python3 sheet.py <pictures folder> <output.png> [columns] [numbers...]"""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageOps
P, out = sys.argv[1:3]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 5; only = set(sys.argv[4:])
rows = [l.split("\t") for l in open(f"{P}/list.tsv").read().splitlines()]; rows = [r for r in rows if not only or r[0][:2] in only]
W, H = (1000, 330) if cols < 4 else (620, 250); F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s)
n = -(-len(rows) // cols); o = Image.new("RGB", (W * cols, H * n + 30), "white"); d = ImageDraw.Draw(o)
for i, (f, name, kind) in enumerate(rows):
    x, y = i % cols * W, i // cols * H; m = ImageOps.contain(Image.open(f"{P}/{f}.png").convert("L"), (W - 110, H - 130), Image.LANCZOS)
    o.paste((10, 10, 12), (x + 55, y + 45 + (H - 130 - m.height) // 2), m)
    s = 24 if cols < 4 else 19; d.text((x + 55, y + H - 52), f[:2], fill=(20, 20, 20), font=F(s)); d.text((x + 55 + s * 1.7, y + H - 52), f"{name}", fill=(135, 135, 135), font=F(s))
o.save(out, optimize=True); print(len(rows), o.size)
