"""Lays out the six on one sheet. python3 sheet.py <output.png> [turned.png]"""
import sys, glob
from PIL import Image, ImageDraw, ImageFont
INK, LIGHT = (10, 10, 12), (236, 235, 231); F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s)
names = ["Soft feet", "Round feet", "Rounder box", "Wide slits", "Upright", "Squarer box"]; fs = sorted(glob.glob("8[2-7]-*.png"))
W, H = 800, 900; o = Image.new("RGB", (W * 3, H * 2), "white"); d = ImageDraw.Draw(o); t = Image.new("RGB", (1500, 300 * 6), "white")
def at(im, h): return im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
for i, (f, n) in enumerate(zip(fs, names)):
    im = Image.open(f).convert("L"); x, y = i % 3 * W, i // 3 * H; m = at(im, 290); o.paste(INK, (x + (W - m.width) // 2, y + 60), m)
    s = f"{f[:2]}  {n}"; d.text((x + W / 2, y + 410), s, fill=(110, 110, 110), font=F(30), anchor="mm")
    sx = x + 150
    for h in (96, 48, 24, 16): m = at(im, h); o.paste(INK, (sx, y + 560 - h), m); sx += m.width + 36
    d.text((x + W / 2, y + 592), "96, 48, 24 and 16 pixels tall", fill=(160, 160, 160), font=F(20), anchor="mm")
    d.rectangle([x, y + 640, x + W, y + H - 1], fill=INK); m = at(im, 150); o.paste(LIGHT, (x + (W - m.width) // 2, y + 695), m)
    for j, g in enumerate((0, 90, 180, 270)): m = at(im, 120).rotate(g, expand=True); t.paste(INK, (150 + j * 300 - m.width // 2, 150 + i * 300 - m.height // 2), m)
    m = at(im, 16); m = m.resize((m.width * 8, m.height * 8), Image.NEAREST); t.paste(INK, (1220, 86 + i * 300), m)
o.save(sys.argv[1], optimize=True)
if len(sys.argv) > 2: t.save(sys.argv[2])
