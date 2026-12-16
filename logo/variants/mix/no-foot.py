"""94 large, then beside 92 and 89. python3 no-foot.py <output.png> [turned.png]"""
import sys
from PIL import Image, ImageDraw, ImageFont
INK, LIGHT, PK = (10, 10, 12), (236, 235, 231), (240, 60, 120); F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s)
im = {n: Image.open(f).convert("L") for n, f in ((94, "94-softer-no-foot.png"), (92, "92-arm-and-foot-softer.png"), (89, "89-second-leg-softer.png"))}
at = lambda m, h: m.resize((round(m.width * h / m.height), h), Image.BOX if h < 60 else Image.LANCZOS)
o = Image.new("RGB", (2100, 1500), "white"); d = ImageDraw.Draw(o); G = (120, 120, 120)
k = 100; m = at(im[94], 4 * k); o.paste(INK, (90, 90), m); o.paste(INK, (1130, 90), m)
for i in range(10): d.line([(1130 + i * k, 70), (1130 + i * k, 90 + 4 * k + 20)], fill=PK, width=2)
for i in range(5): d.line([(1110, 90 + i * k), (1130 + 9 * k + 20, 90 + i * k)], fill=PK, width=2)
d.text((540, 550), "94  92 without the foot", fill=G, font=F(30), anchor="mm"); d.text((1580, 550), "on its grid: 9 x 4 units, gaps as wide as the legs", fill=G, font=F(30), anchor="mm")
for i, (n, t) in enumerate(((94, "94, no foot"), (92, "92, with the foot"), (89, "89, no foot, narrower gaps"))):
    x = i * 700; m = at(im[n], 190); o.paste(INK, (x + (700 - m.width) // 2, 680), m); d.text((x + 350, 915), t, fill=G, font=F(26), anchor="mm")
    s = [at(im[n], h) for h in (96, 48, 24, 16)]; sx = x + (700 - sum(q.width for q in s) - 90) // 2
    for q in s: o.paste(INK, (sx, 1090 - q.height), q); sx += q.width + 30
    d.text((x + 350, 1125), "96, 48, 24 and 16 pixels tall", fill=(160, 160, 160), font=F(20), anchor="mm")
    d.rectangle([x, 1180, x + 700, 1500], fill=INK); m = at(im[n], 150); o.paste(LIGHT, (x + (700 - m.width) // 2, 1265), m)
o.save(sys.argv[1], optimize=True)
if len(sys.argv) > 2:
    t = Image.new("RGB", (1650, 420), "white")
    for j, g in enumerate((0, 90, 180, 270)): m = at(im[94], 120).rotate(g, expand=True); t.paste(INK, (160 + j * 310 - m.width // 2, 210 - m.height // 2), m)
    m = at(im[94], 16); t.paste(INK, (1270, 130), m.resize((m.width * 10, 160), Image.NEAREST)); t.save(sys.argv[2])
