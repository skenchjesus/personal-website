"""Draws the pill logo (number 76, finished) and all its files.

The grid, in units:
  the pill is 8 wide and 4 tall, with fully round ends (radius 2)
  the O is a hole of radius 1, so the ring around it is 1 thick
  the middle leg is 1 thick, and the gap between the last cut and the O is 1
  both cuts are 1/2 wide, with round tops level with the top of the O
  the cuts lean 1 unit sideways over the full height of 4

mo-small is the same logo with wider cuts, for 16 pixels tall and under.

Run from the site folder:  python3 logo/pill/make.py
"""
import math, os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
INK, LIGHT = (10, 10, 12), (236, 235, 231)
LEAN = 1 / 4            # sideways movement per unit of height
ROUND = 0.09            # how much the sharp corners are softened


def logo(length=8.0, cut=0.5, leg=1.0, third=1.0, lean=LEAN, hole=1.0):
    """The outline as a list of steps: ('L', x, y) or ('A', radius, turn, x, y, centre x, centre y)."""
    c = 1 / math.hypot(1, lean); half = cut / 2 / c; r = ROUND
    cx = length - 2                                   # centre of the O and of the right end
    right = cx - hole - third - half                  # middle of each cut, at half height
    left = right - (leg + cut) / c
    n = (c, lean * c)                                 # points straight out of a cut's right side

    def side(mid, s):                                 # a point on one side of a cut, at height y
        return lambda y: (mid + s * half - (y - 2) * lean, y)

    def foot(mid, s):
        """Softened corner where a cut's side meets the bottom edge: (point on cut, centre, point on edge, on the curve?)"""
        ox, oy = side(mid, s)(2); ox += s * n[0] * r; oy += s * n[1] * r      # the side, moved into the solid by r
        y = 4 - r; x = ox - (y - oy) * lean                                  # try the flat part first
        curve = x < 2
        if curve:                                                           # it lands on the round end instead
            d = (-lean * c, c); px, py = ox - 2, oy - 2
            b = px * d[0] + py * d[1]; t = -b + math.sqrt(b * b - (px * px + py * py - (2 - r) ** 2))
            x, y = ox + t * d[0], oy + t * d[1]
        on_cut = (x - s * n[0] * r, y - s * n[1] * r)
        on_edge = (2 + (x - 2) * 2 / (2 - r), 2 + (y - 2) * 2 / (2 - r)) if curve else (x, 4)
        return on_cut, (x, y), on_edge, curve

    def cut_steps(mid, prev_curve):
        """From the bottom edge, up the right side, over the top, down the left side."""
        on_cut, o, on_edge, curve = foot(mid, 1)
        steps = []
        if curve and not prev_curve: steps += [("L", 2, 4)]
        steps += [("A", 2, 1, *on_edge, 2, 2)] if curve else [("L", *on_edge)]
        steps += [("A", r, 1, *on_cut, *o)]
        top = 2 - hole + cut / 2; m = mid - (top - 2) * lean
        a, b = (m + n[0] * cut / 2, top + n[1] * cut / 2), (m - n[0] * cut / 2, top - n[1] * cut / 2)
        steps += [("L", *a), ("A", cut / 2, 0, *b, m, top)]
        on_cut, o, on_edge, curve2 = foot(mid, -1)
        return steps + [("L", *on_cut), ("A", r, 1, *on_edge, *o)], curve2

    s1, c1 = cut_steps(right, False); s2, c2 = cut_steps(left, c1)
    outline = [("M", 2, 0), ("L", cx, 0), ("A", 2, 1, cx + 2, 2, cx, 2), ("A", 2, 1, cx, 4, cx, 2)] + s1 + s2
    outline += ([] if c2 else [("L", 2, 4)]) + [("A", 2, 1, 0, 2, 2, 2), ("A", 2, 1, 2, 0, 2, 2)]
    ring = [("M", cx - hole, 2), ("A", hole, 1, cx + hole, 2, cx, 2), ("A", hole, 1, cx - hole, 2, cx, 2)]
    return dict(paths=[outline, ring], width=length)


def svg_path(m):
    f = lambda v: f"{round(v * 100, 2):g}"; out = []
    for p in m["paths"]:
        s = ""
        for step in p:
            if step[0] in "ML": s += f"{step[0]}{f(step[1])} {f(step[2])}"
            else: s += f"A{f(step[1])} {f(step[1])} 0 0 {step[2]} {f(step[3])} {f(step[4])}"
        out.append(s + "Z")
    return "\n    ".join(out)

def flat(p):
    pts = []
    for step in p:
        if step[0] in "ML": pts.append(step[1:3]); continue
        _, r, turn, x, y, ox, oy = step; x0, y0 = pts[-1]
        a0, a1 = math.atan2(y0 - oy, x0 - ox), math.atan2(y - oy, x - ox)
        sweep = (a1 - a0) % (2 * math.pi) if turn else -((a0 - a1) % (2 * math.pi))
        pts += [(ox + r * math.cos(a0 + sweep * k / 90), oy + r * math.sin(a0 + sweep * k / 90)) for k in range(1, 91)]
    return pts

def mask(m, height):
    """The logo as a grey picture, `height` pixels tall."""
    k = 8 if height < 400 else 4; u = height * k / 4
    im = Image.new("L", (math.ceil(m["width"] * height / 4) * k, height * k), 0); d = ImageDraw.Draw(im)
    for p, fill in zip(m["paths"], (255, 0)): d.polygon([(x * u - .5, y * u - .5) for x, y in flat(p)], fill=fill)
    return im.resize((im.width // k, height), Image.BOX)

NOTE = """  <!-- m + o in one pill. Grid: 8 x 4 units, 100 per unit. Ends are radius 2, the O is radius 1.
       Both cuts are {cut} unit wide and lean 1 unit over the height of 4. Made by make.py. -->"""

def save_svg(m, name, colour, cut):
    open(f"{HERE}/{name}.svg", "w").write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" role="img" aria-label="MO">\n{NOTE.format(cut=cut)}\n'
        f'  <path fill="#{"%02x%02x%02x" % colour}" fill-rule="evenodd" d="{svg_path(m)}"/>\n</svg>\n')

def save_png(m, name, colour):
    a = mask(m, 1200); im = Image.new("RGBA", a.size, colour + (0,)); im.putalpha(a); im.save(f"{HERE}/{name}.png", optimize=True)

def sheet(big, small):
    F = lambda s: ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", s); G, PK = (130, 130, 130), (240, 60, 120)
    o = Image.new("RGB", (2300, 1620), "white"); d = ImageDraw.Draw(o); say = lambda x, y, t, s=26: d.text((x, y), t, fill=G, font=F(s))
    say(80, 50, "construction: 8 x 4 units"); k = 110; x0, y0 = 80, 120; o.paste(INK, (x0, y0), mask(big, 4 * k))
    for i in range(9): d.line([(x0 + i * k, y0 - 14), (x0 + i * k, y0 + 4 * k + 14)], fill=PK, width=2)
    for i in range(5): d.line([(x0 - 14, y0 + i * k), (x0 + 8 * k + 14, y0 + i * k)], fill=PK, width=2)
    say(1240, 50, "clear space: keep 1 unit empty all round"); k = 88; x0, y0 = 1240, 120
    d.rectangle([x0, y0, x0 + 10 * k, y0 + 6 * k], fill=(244, 240, 242)); o.paste(INK, (x0 + k, y0 + k), mask(big, 4 * k))
    for i, (b, f) in enumerate((((255, 255, 255), INK), (LIGHT, INK), ((255, 92, 0), INK), (INK, LIGHT))):
        x = i * 575; d.rectangle([x, 740, x + 575, 1180], fill=b); o.paste(f, (x + 107, 870), mask(big, 180))
    d.line([(0, 740), (575, 740)], fill=(225, 225, 225)); d.line([(0, 1180), (575, 1180)], fill=(225, 225, 225))
    say(80, 1230, "sizes, in pixels tall. 16 and under use the small cut"); x = 80
    for h in (160, 96, 64, 40, 24, 16, 12, 8):
        q = mask(small if h <= 16 else big, h); o.paste(INK, (x, 1480 - h), q); d.text((x, 1500), str(h), fill=(150, 150, 150), font=F(22)); x += q.width + 44
    say(1420, 1230, "16, 12 and 8 enlarged: standard cut above, small cut below", 24)
    for row, m in enumerate((big, small)):
        x = 1420
        for h in (16, 12, 8): q = mask(m, h); q = q.resize((q.width * 9, h * 9), Image.NEAREST); o.paste(INK, (x, 1430 + row * 160 - q.height), q); x += q.width + 36
    o.save(f"{HERE}/sheet.png", optimize=True)

if __name__ == "__main__":
    big, small = logo(), logo(cut=0.75, leg=0.9, third=0.8)
    save_svg(big, "mo", INK, "1/2"); save_svg(big, "mo-light", LIGHT, "1/2"); save_svg(small, "mo-small", INK, "3/4"); save_svg(small, "mo-small-light", LIGHT, "3/4")
    save_png(big, "mo", INK); save_png(big, "mo-light", LIGHT); sheet(big, small); print("done")
