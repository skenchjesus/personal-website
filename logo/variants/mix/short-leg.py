"""The user's version (95) beside two adjustments. python3 short-leg.py <output.png>"""
import sys
from PIL import Image, ImageDraw, ImageFont
INK, LIGHT, PK = (10, 10, 12), (236, 235, 231), (240, 60, 120); F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s)
at = lambda m, h: m.resize((round(m.width * h / m.height), h), Image.BOX if h < 60 else Image.LANCZOS)
W = 900; o = Image.new("RGB", (W * 3, 1480), "white"); d = ImageDraw.Draw(o); G = (115, 115, 115)
for i, (f, t, u) in enumerate((("95-yours", "95  Yours", "middle leg ends at 2.5 units"), ("96-middle-meets-the-foot-line", "96  Longer middle leg", "it ends at 3, level with the foot and the O"), ("97-all-on-the-grid", "97  All on the grid", "leg ends at 2, and the foot is as long as the arm"))):
    m = Image.open(f + ".png").convert("L"); x = i * W; k = 80; q = at(m, 4 * k); x0 = x + (W - 9 * k) // 2
    o.paste(INK, (x0, 70), q); d.text((x + W / 2, 450), t, fill=INK, font=F(32), anchor="mm"); d.text((x + W / 2, 495), u, fill=G, font=F(24), anchor="mm")
    k2 = 56; x1 = x + (W - 9 * k2) // 2; y1 = 590; o.paste((190, 190, 190), (x1, y1), at(m, 4 * k2))
    for j in range(10): d.line([(x1 + j * k2, y1 - 10), (x1 + j * k2, y1 + 4 * k2 + 10)], fill=PK, width=2)
    for j in range(5): d.line([(x1 - 10, y1 + j * k2), (x1 + 9 * k2 + 10, y1 + j * k2)], fill=PK, width=2)
    s = [at(m, h) for h in (96, 48, 24, 16)]; sx = x + (W - sum(p.width for p in s) - 108) // 2
    for p in s: o.paste(INK, (sx, 1020 - p.height), p); sx += p.width + 36
    d.text((x + W / 2, 1060), "96, 48, 24 and 16 pixels tall", fill=(160, 160, 160), font=F(20), anchor="mm")
    d.rectangle([x, 1120, x + W, 1480], fill=(56, 56, 56)); p = at(m, 180); o.paste((237, 238, 233), (x + (W - p.width) // 2, 1210), p)
o.save(sys.argv[1], optimize=True)
