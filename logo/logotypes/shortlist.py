"""The favourites: large, at three small sizes, and on dark. python3 shortlist.py <pictures folder> <output.png> <numbers...>"""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageOps
P, out, *pick = sys.argv[1:]; INK, LIGHT = (10, 10, 12), (236, 235, 231)
rows = {l[:2]: l.split("\t") for l in open(f"{P}/list.tsv").read().splitlines()}; F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s)
W, H = 1200, 760; o = Image.new("RGB", (W * 2, H * -(-len(pick) // 2)), "white"); d = ImageDraw.Draw(o)
for i, n in enumerate(pick):
    f, name, _ = rows[n]; x, y = i % 2 * W, i // 2 * H; im = Image.open(f"{P}/{f}.png").convert("L")
    m = ImageOps.contain(im, (960, 230), Image.LANCZOS); o.paste(INK, (x + 70, y + 60 + (230 - m.height) // 2), m)
    d.text((x + 70, y + 325), n, fill=INK, font=F(28)); d.text((x + 118, y + 325), name, fill=(130, 130, 130), font=F(28))
    sx = x + 70
    for w in (340, 220, 140): m = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS); o.paste(INK, (sx, y + 450 - m.height // 2), m); d.text((sx, y + 500), f"{w} px wide", fill=(160, 160, 160), font=F(18)); sx += w + 70
    d.rectangle([x, y + 550, x + W, y + H - 1], fill=INK); m = ImageOps.contain(im, (620, 130), Image.LANCZOS); o.paste(LIGHT, (x + 70, y + 655 - m.height // 2), m)
o.save(out, optimize=True); print(o.size)
