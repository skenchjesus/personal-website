"""Lays out the two parents and the six crosses. python3 sheet.py <output.png> [turned.png]"""
import sys, glob
from PIL import Image, ImageDraw, ImageFont
INK, LIGHT = (10, 10, 12), (236, 235, 231); F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s)
alpha = lambda p: (lambda a: a.crop(a.getbbox()))(Image.open(p).convert("RGBA").getchannel("A"))
at = lambda im, h: im.resize((round(im.width * h / im.height), h), Image.BOX if h < 60 else Image.LANCZOS)
old, new = alpha("../../mo.png"), alpha("../../soft/mo.png")
names = ["Second leg", "Second leg, softer", "Short arm", "Arm and foot", "Arm and foot, softer", "85 with the arm"]; fs = sorted(glob.glob("[89][0-9]-*.png"))
W, H, T = 800, 860, 420; o = Image.new("RGB", (W * 3, T + H * 2), "white"); d = ImageDraw.Draw(o); t = Image.new("RGB", (1600, 1800), "white")
d.rectangle([0, 0, W * 3, T], fill=(244, 243, 240))
for x, im, n in ((W * 0.95, old, "your current logo"), (W * 2.05, new, "85")):
    m = at(im, 190); o.paste(INK, (int(x - m.width / 2), 80), m); d.text((x, 320), n, fill=(110, 110, 110), font=F(28), anchor="mm")
d.text((W * 1.5, 175), "+", fill=(150, 150, 150), font=F(70), anchor="mm")
for i, (f, n) in enumerate(zip(fs, names)):
    im = Image.open(f).convert("L"); x, y = i % 3 * W, T + i // 3 * H; m = at(im, 270); o.paste(INK, (x + (W - m.width) // 2, y + 70), m)
    d.text((x + W / 2, y + 400), f"{f[:2]}  {n}", fill=(110, 110, 110), font=F(30), anchor="mm")
    sizes = [at(im, h) for h in (96, 48, 24, 16)]; sx = x + (W - sum(s.width for s in sizes) - 108) // 2
    for s in sizes: o.paste(INK, (sx, y + 545 - s.height), s); sx += s.width + 36
    d.text((x + W / 2, y + 580), "96, 48, 24 and 16 pixels tall", fill=(160, 160, 160), font=F(20), anchor="mm")
    d.rectangle([x, y + 620, x + W, y + H - 1], fill=INK); m = at(im, 140); o.paste(LIGHT, (x + (W - m.width) // 2, y + 670), m)
    for j, g in enumerate((0, 90, 180, 270)): m = at(im, 115).rotate(g, expand=True); t.paste(INK, (150 + j * 300 - m.width // 2, 150 + i * 300 - m.height // 2), m)
    m = at(im, 16); m = m.resize((m.width * 10, 160), Image.NEAREST); t.paste(INK, (1200, 70 + i * 300), m)
o.save(sys.argv[1], optimize=True)
if len(sys.argv) > 2: t.save(sys.argv[2])
