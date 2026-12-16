"""Draws the refined logo (the user's drawing, number 95, put on one set of rules) and all its files.

The rules, in units:
  every stroke is 1 thick, and every gap is 1 wide
  every corner, inside and out, has radius 1/3; the O is a circle of radius 1
  the foot sticks out 2/3: one corner turning out, one turning in, and nothing between them
  the middle leg stops at 2 1/3, which is what makes the gap between it and the foot exactly 1

That last gap runs corner to corner. The two corners' centres are 1 apart sideways and 4/3 apart in height,
a 3-4-5 triangle, so they are 5/3 apart; take off the two radii (1/3 each) and 1 is left.

Everything sits on thirds of a unit, so the SVG uses 120 steps to the unit and has only whole numbers in it.
Pictures are sharpest when the height is a multiple of 12 pixels.

Run from the site folder:  python3 logo/refined/make.py
"""
import math, os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
INK, LIGHT = (10, 10, 12), (236, 235, 231)
T = 1 / 3
W, H, CORNER, FOOT, MIDDLE = 9, 4, T, 2 * T, 2 + T
# the outline before its corners are rounded, clockwise from the arm's top left
POINTS = [(0, 0), (9, 0), (9, 4), (5, 4), (5, 1), (4, 1), (4, MIDDLE), (3, MIDDLE), (3, 1), (2, 1), (2, 3), (2 + FOOT, 3), (2 + FOOT, 4), (1, 4), (1, 1), (0, 1)]
O = (7, 2, 1)

def rounded(r=CORNER, pts=POINTS):
    """Each corner as (where the curve starts, where it ends, its centre, 1 if it turns right / 0 if left)."""
    out = []
    for i, q in enumerate(pts):
        unit = lambda p: ((p[0] - q[0]) / (d := math.dist(p, q)), (p[1] - q[1]) / d); a, b = unit(pts[i - 1]), unit(pts[(i + 1) % len(pts)])
        out.append(((q[0] + a[0] * r, q[1] + a[1] * r), (q[0] + b[0] * r, q[1] + b[1] * r), (q[0] + (a[0] + b[0]) * r, q[1] + (a[1] + b[1]) * r), int(b[0] * a[1] - b[1] * a[0] > 0)))
    return out

def svg_path():
    n = lambda v: f"{round(v * 120, 3):g}"; s = ""
    for i, (p, q, _, right) in enumerate(rounded()): s += f"{'L' if i else 'M'}{n(p[0])} {n(p[1])}A{n(CORNER)} {n(CORNER)} 0 0 {right} {n(q[0])} {n(q[1])}"
    x, y, r = O; return s + f"Z\n    M{n(x - r)} {n(y)}A{n(r)} {n(r)} 0 1 0 {n(x + r)} {n(y)}A{n(r)} {n(r)} 0 1 0 {n(x - r)} {n(y)}Z"

def mask(height):
    """The logo as a grey picture, `height` pixels tall."""
    k = 24 if height < 60 else 8 if height < 400 else 4; u = height * k / H; im = Image.new("L", (math.ceil(W * height / H) * k, height * k), 0); d = ImageDraw.Draw(im); pts = []
    for p, q, c, right in rounded():
        a, b = math.atan2(p[1] - c[1], p[0] - c[0]), math.atan2(q[1] - c[1], q[0] - c[0]); turn = (b - a + math.pi) % (2 * math.pi) - math.pi
        pts += [(c[0] + CORNER * math.cos(a + turn * i / 40), c[1] + CORNER * math.sin(a + turn * i / 40)) for i in range(41)]
    d.polygon([(x * u - .5, y * u - .5) for x, y in pts], fill=255); x, y, r = O; d.ellipse([(x - r) * u, (y - r) * u, (x + r) * u - 1, (y + r) * u - 1], fill=0)
    return im.resize((im.width // k, height), Image.BOX)

def save(name, colour):
    open(f"{HERE}/{name}.svg", "w").write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 480" role="img" aria-label="MO">
  <!-- 9 x 4 units, 120 per unit. Every stroke and every gap is 1 unit; every corner has radius 1/3.
       Made by make.py. To recolour it, change fill. -->
  <path fill="#{"%02x%02x%02x" % colour}" fill-rule="evenodd" d="{svg_path()}"/>\n</svg>\n''')
    a = mask(1200); im = Image.new("RGBA", a.size, colour + (0,)); im.putalpha(a); im.save(f"{HERE}/{name}.png", optimize=True)

def sheet():
    F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s); G, PK, BL = (130, 130, 130), (240, 60, 120), (30, 120, 240)
    o = Image.new("RGB", (2300, 1620), "white"); d = ImageDraw.Draw(o); say = lambda x, y, t, s=26: d.text((x, y), t, fill=G, font=F(s))
    say(80, 50, "construction: one circle, 1 unit wide, fits every stroke and every gap"); k = 111; x0, y0 = 80, 130
    for i in range(W * 3 + 1): d.line([(x0 + i * k / 3, y0), (x0 + i * k / 3, y0 + 4 * k)], fill=(236, 236, 236), width=1)
    for i in range(H * 3 + 1): d.line([(x0, y0 + i * k / 3), (x0 + 9 * k, y0 + i * k / 3)], fill=(236, 236, 236), width=1)
    o.paste(INK, (x0, y0), mask(4 * k))
    ring = lambda x, y, c: d.ellipse([x0 + (x - .5) * k, y0 + (y - .5) * k, x0 + (x + .5) * k, y0 + (y + .5) * k], outline=c, width=4)
    for x, y in ((.5, .5), (1.5, 2.3), (3.5, MIDDLE - .5), (5.5, 2), (8.5, 2), (7, .5), (7, 3.5), (2.5, .5)): ring(x, y, PK)
    (ax, ay), (bx, by) = (2 + FOOT - CORNER, 3 + CORNER), (3 + CORNER, MIDDLE - CORNER)                 # the foot's corner and the leg's
    for x, y in ((2.5, 1.7), (4.5, 2), ((ax + bx) / 2, (ay + by) / 2)): ring(x, y, BL)
    say(1240, 50, "clear space: keep 1 unit empty all round"); k = 86; x0, y0 = 1240, 130
    d.rectangle([x0, y0, x0 + 11 * k, y0 + 6 * k], fill=(244, 240, 242)); o.paste(INK, (x0 + k, y0 + k), mask(4 * k))
    for i, (b, f) in enumerate((((255, 255, 255), INK), (LIGHT, INK), ((255, 92, 0), INK), ((56, 56, 56), LIGHT))):
        x = i * 575; d.rectangle([x, 740, x + 575, 1180], fill=b); q = mask(180); o.paste(f, (x + (575 - q.width) // 2, 870), q)
    d.line([(0, 740), (575, 740)], fill=(225, 225, 225)); d.line([(0, 1180), (575, 1180)], fill=(225, 225, 225))
    say(80, 1230, "sizes, in pixels tall"); x = 80
    for h in (144, 96, 60, 36, 24, 16, 12): q = mask(h); o.paste(INK, (x, 1480 - h), q); d.text((x, 1500), str(h), fill=(150, 150, 150), font=F(22)); x += q.width + 44
    say(1330, 1230, "24, 16 and 12, enlarged"); x = 1330
    for h in (24, 16, 12): q = mask(h); q = q.resize((q.width * 7, h * 7), Image.NEAREST); o.paste(INK, (x, 1480 - q.height), q); x += q.width + 36
    o.save(f"{HERE}/sheet.png", optimize=True)

if __name__ == "__main__":
    save("mo", INK); save("mo-light", LIGHT); sheet(); print("done")
