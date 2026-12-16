"""Draws the soft logo (number 85, finished) and all its files.

Made only of straight lines and four sizes of circle, in units:
  the box is 8.5 wide and 4 tall, and its corners have radius 1, the same as the O
  every stroke is exactly 1 thick where it is thinnest: the top, the middle leg, the ring round the O
  the slits are 3/4 wide, with round tops level with the top of the O
  the legs end in half circles (radius 1/2)
  the lean is worked out, not chosen: it is the one that lets the first foot run straight into the corner

Run from the site folder:  python3 logo/soft/make.py
"""
import math, os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
INK, LIGHT = (10, 10, 12), (236, 235, 231)
W, H, R, SLIT, FOOT = 8.5, 4, 1, 0.75, 0.5

def first_foot(k):
    """Where the first foot's circle is centred if the slits move k sideways per unit of height."""
    return W - 2 - (1 + 1 + SLIT + 1 + SLIT + FOOT) * math.hypot(1, k) - 1.5 * k

def solve():
    """Halve the range again and again until the first foot sits exactly under the corner's centre."""
    lo, hi = 0, 1
    for _ in range(60):
        mid = (lo + hi) / 2
        if first_foot(mid) > R: lo = mid
        else: hi = mid
    return lo

LEAN = solve()

def logo():
    """The outline as steps: ('L', x, y) or ('A', radius, turn, x, y, centre x, centre y)."""
    k, s = LEAN, math.hypot(1, LEAN); n = (1 / s, k / s)                 # n points straight out of a slit's right side
    along = lambda gap, y: (W - 2 - gap * s - (y - 2) * k, y)             # the point `gap` away from the O's centre line, at height y
    out = lambda p, r: (p[0] + n[0] * r, p[1] + n[1] * r)
    steps = [("M", R, 0), ("L", W - R, 0), ("A", R, 1, W, R, W - R, R), ("L", W, H - R), ("A", R, 1, W - R, H, W - R, H - R)]
    third, second, first = along(2 - FOOT, H - FOOT), along(2 + SLIT + FOOT, H - FOOT), along(3 + 2 * SLIT + FOOT, H - FOOT)
    tops = along(2 + SLIT / 2, 1 + SLIT / 2), along(3 + 1.5 * SLIT, 1 + SLIT / 2)
    steps += [("L", third[0], H), ("A", FOOT, 1, *out(third, -FOOT), *third)]
    for top, foot in zip(tops, (second, first)):                          # up one side of a slit, over its top, down to the next foot
        steps += [("L", *out(top, SLIT / 2)), ("A", SLIT / 2, 0, *out(top, -SLIT / 2), *top), ("L", *out(foot, FOOT))]
        if foot is second: steps += [("A", FOOT, 1, *out(foot, -FOOT), *foot)]
    steps += [("A", FOOT, 1, first[0], H, *first), ("A", R, 1, 0, H - R, R, H - R), ("L", 0, R), ("A", R, 1, R, 0, R, R)]
    cx = W - 2
    return dict(paths=[steps, [("M", cx - 1, 2), ("A", 1, 1, cx + 1, 2, cx, 2), ("A", 1, 1, cx - 1, 2, cx, 2)]],
                circles=[(R, R, R), (W - R, R, R), (W - R, H - R, R), (R, H - R, R), (cx, 2, 1)] + [(*p, FOOT) for p in (first, second, third)] + [(*p, SLIT / 2) for p in tops])

def svg_path(m):
    f = lambda v: f"{round(v * 100, 2):g}"; out = []
    for p in m["paths"]:
        s = "".join(f"{t[0]}{f(t[1])} {f(t[2])}" if t[0] in "ML" else f"A{f(t[1])} {f(t[1])} 0 0 {t[2]} {f(t[3])} {f(t[4])}" for t in p); out.append(s + "Z")
    return "\n    ".join(out)

def flat(p):
    pts = []
    for t in p:
        if t[0] in "ML": pts.append(t[1:3]); continue
        _, r, turn, x, y, ox, oy = t; x0, y0 = pts[-1]; a0, a1 = math.atan2(y0 - oy, x0 - ox), math.atan2(y - oy, x - ox)
        sweep = (a1 - a0) % (2 * math.pi) if turn else -((a0 - a1) % (2 * math.pi))
        pts += [(ox + r * math.cos(a0 + sweep * i / 90), oy + r * math.sin(a0 + sweep * i / 90)) for i in range(1, 91)]
    return pts

def mask(m, height):
    """The logo as a grey picture, `height` pixels tall."""
    k = 16 if height < 60 else 8 if height < 400 else 4; u = height * k / H
    im = Image.new("L", (math.ceil(W * height / H) * k, height * k), 0); d = ImageDraw.Draw(im)
    for p, fill in zip(m["paths"], (255, 0)): d.polygon([(x * u - .5, y * u - .5) for x, y in flat(p)], fill=fill)
    return im.resize((im.width // k, height), Image.BOX)

def save_svg(m, name, colour):
    open(f"{HERE}/{name}.svg", "w").write(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 850 400" role="img" aria-label="MO">
  <!-- m + o in one rounded box, 8.5 x 4 units, 100 per unit. Corners and the O have radius 1, the feet 1/2,
       the slits are 3/4 wide, and every stroke is 1 thick. Made by make.py. To recolour it, change fill. -->
  <path fill="#{"%02x%02x%02x" % colour}" fill-rule="evenodd" d="{svg_path(m)}"/>\n</svg>\n''')

def save_png(m, name, colour):
    a = mask(m, 1200); im = Image.new("RGBA", a.size, colour + (0,)); im.putalpha(a); im.save(f"{HERE}/{name}.png", optimize=True)

def sheet(m):
    F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s); G, PK = (130, 130, 130), (240, 60, 120)
    o = Image.new("RGB", (2300, 1620), "white"); d = ImageDraw.Draw(o); say = lambda x, y, t, s=26: d.text((x, y), t, fill=G, font=F(s))
    say(80, 50, "construction: circles and straight lines"); k = 110; x0, y0 = 80, 130; o.paste(INK, (x0, y0), mask(m, 4 * k))
    for x, y, r in m["circles"]: d.ellipse([x0 + (x - r) * k, y0 + (y - r) * k, x0 + (x + r) * k, y0 + (y + r) * k], outline=PK, width=3)
    say(1240, 50, "clear space: keep 1 unit empty all round"); k = 86; x0, y0 = 1240, 130
    d.rectangle([x0, y0, x0 + 10.5 * k, y0 + 6 * k], fill=(244, 240, 242)); o.paste(INK, (x0 + k, y0 + k), mask(m, 4 * k))
    for i, (b, f) in enumerate((((255, 255, 255), INK), (LIGHT, INK), ((255, 92, 0), INK), (INK, LIGHT))):
        x = i * 575; d.rectangle([x, 740, x + 575, 1180], fill=b); q = mask(m, 180); o.paste(f, (x + (575 - q.width) // 2, 870), q)
    d.line([(0, 740), (575, 740)], fill=(225, 225, 225)); d.line([(0, 1180), (575, 1180)], fill=(225, 225, 225))
    say(80, 1230, "sizes, in pixels tall"); x = 80
    for h in (160, 96, 64, 40, 24, 16, 12, 8): q = mask(m, h); o.paste(INK, (x, 1480 - h), q); d.text((x, 1500), str(h), fill=(150, 150, 150), font=F(22)); x += q.width + 44
    say(1480, 1230, "16, 12 and 8, enlarged"); x = 1480
    for h in (16, 12, 8): q = mask(m, h); q = q.resize((q.width * 9, h * 9), Image.NEAREST); o.paste(INK, (x, 1480 - q.height), q); x += q.width + 36
    o.save(f"{HERE}/sheet.png", optimize=True)

if __name__ == "__main__":
    m = logo(); save_svg(m, "mo", INK); save_svg(m, "mo-light", LIGHT); save_png(m, "mo", INK); save_png(m, "mo-light", LIGHT); sheet(m)
    print(f"done. lean {LEAN:.4f}, {math.degrees(math.atan(LEAN)):.1f} degrees")
