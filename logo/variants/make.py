"""Draws the 50 logo variants: one SVG each in svg/, plus sheet.png and shortlist.png.

Units are the logo's own grid: every stroke in the original is 1 unit.
A mark is a list of closed shapes. Where two shapes overlap, the overlap
flips (solid becomes empty), which is how the O is cut out of its block.

Run:  python3 logo/variants/make.py
"""
import math, os
from PIL import Image, ImageDraw, ImageChops, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
INK = (10, 10, 12)


# ---------- shapes ----------
def P(pts, r=.25, **special):
    """A polygon with rounded corners. c3=2 gives corner number 3 a radius of 2."""
    radii = [special.get(f"c{i}", r) for i in range(len(pts))]
    return ("poly", [(float(x), float(y)) for x, y in pts], radii)

def R(x0, y0, x1, y1, r=.25):
    return P([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r)

def E(cx, cy, rx, ry=None):
    return ("oval", cx, cy, rx, ry or rx)

def corners(shape):
    """Each corner as (start of curve, end of curve, radius, turn)."""
    _, pts, radii = shape
    out, n = [], len(pts)
    for i in range(n):
        a, b, c, r = pts[i - 1], pts[i], pts[(i + 1) % n], radii[i]
        ux, uy = a[0] - b[0], a[1] - b[1]; vx, vy = c[0] - b[0], c[1] - b[1]
        lu, lv = math.hypot(ux, uy), math.hypot(vx, vy)
        ux, uy, vx, vy = ux / lu, uy / lu, vx / lv, vy / lv
        half = math.acos(max(-1, min(1, ux * vx + uy * vy))) / 2
        t = r / math.tan(half) if r else 0
        turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        out.append(((b[0] + ux * t, b[1] + uy * t), (b[0] + vx * t, b[1] + vy * t), r, turn > 0, half, b, (ux + vx, uy + vy)))
    return out

def flat(shape):
    """The outline as many short straight steps, for drawing the picture."""
    if shape[0] == "oval":
        _, cx, cy, rx, ry = shape
        return [(cx + rx * math.cos(k * math.pi / 90), cy + ry * math.sin(k * math.pi / 90)) for k in range(180)]
    out = []
    for p, q, r, _, half, b, (mx, my) in corners(shape):
        if not r: out.append(b); continue
        m = math.hypot(mx, my); d = r / math.sin(half)
        ox, oy = b[0] + mx / m * d, b[1] + my / m * d
        a0, a1 = math.atan2(p[1] - oy, p[0] - ox), math.atan2(q[1] - oy, q[0] - ox)
        sweep = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [(ox + r * math.cos(a0 + sweep * k / 24), oy + r * math.sin(a0 + sweep * k / 24)) for k in range(25)]
    return out

def num(v):
    return f"{round(v * 100, 2):g}"

def d(shape):
    """The outline as SVG path text, with true arcs."""
    if shape[0] == "oval":
        _, cx, cy, rx, ry = shape
        x0, x1, y, a, b = num(cx - rx), num(cx + rx), num(cy), num(rx), num(ry)
        return f"M{x0} {y}A{a} {b} 0 1 0 {x1} {y}A{a} {b} 0 1 0 {x0} {y}Z"
    s = ""
    for i, (p, q, r, turn, *_rest) in enumerate(corners(shape)):
        s += f"{'L' if i else 'M'}{num(p[0])} {num(p[1])}"
        if r: s += f"A{num(r)} {num(r)} 0 0 {int(turn)} {num(q[0])} {num(q[1])}"
    return s + "Z"

def inset(pts, t):
    """The same polygon with every edge moved inward by t."""
    n, out = len(pts), []
    def line(i):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % n]
        l = math.hypot(x1 - x0, y1 - y0); dx, dy = (x1 - x0) / l, (y1 - y0) / l
        return x0 - dy * t, y0 + dx * t, dx, dy
    for i in range(n):
        x1, y1, a, b = line(i - 1); x2, y2, c, e = line(i)
        k = ((x2 - x1) * e - (y2 - y1) * c) / (a * e - b * c)
        out.append((x1 + a * k, y1 + b * k))
    return out

def follow(pts, t, r=.25):
    """The inset polygon, with each corner's curve kept parallel to the original."""
    turns = [c[3] for c in corners(P(pts, 0))]
    q = inset(pts, t)
    return ("poly", q, [max(r - t, 0) if out else r + t for out in turns])

def strip(line, w):
    """A line of width w along some points, square cornered."""
    def side(s):
        out = []
        for i, (x, y) in enumerate(line):
            dirs = []
            for a, b in ((i - 1, i), (i, i + 1)):
                if a >= 0 and b < len(line):
                    dx, dy = line[b][0] - line[a][0], line[b][1] - line[a][1]; l = math.hypot(dx, dy)
                    dirs.append((-dy / l, dx / l))
            nx, ny = sum(v[0] for v in dirs), sum(v[1] for v in dirs)
            out.append((x + s * w / 2 * nx, y + s * w / 2 * ny))
        return out
    return P(side(1) + side(-1)[::-1], 0)

def chamfer(pts, cut):
    """Corners cut straight at 45 degrees. cut = {corner number: size}."""
    out, n = [], len(pts)
    for i, b in enumerate(pts):
        c = cut.get(i, 0)
        if not c: out.append(b); continue
        for o in (pts[i - 1], pts[(i + 1) % n]):
            l = math.hypot(o[0] - b[0], o[1] - b[1])
            out.append((b[0] + (o[0] - b[0]) / l * c, b[1] + (o[1] - b[1]) / l * c))
    return P(out, 0)


# ---------- the logo, with its parts adjustable ----------
def outline(s=1, arm=1, gap=2, foot=1, H=4, block=4, v=None):
    """Corner points. s: stroke, v: thickness of the uprights when it differs."""
    v = v or s
    a, b = arm, arm + v; c = b + gap; e = c + block
    pts = [(0, 0), (e, 0), (e, H), (c, H), (c, s), (b, s)]
    pts += [(b, H - s), (b + foot, H - s), (b + foot, H)] if foot else [(b, H)]
    return pts + [(a, H), (a, s), (0, s)]
#  corner numbers:  0 arm top   1 top right   2 bottom right   3 block foot   4, 5 first space
#                   6 inner bend   7, 8 foot end   9 heel   10 under arm   11 arm end

B = outline()
O = E(6, 2, 1)
def moved(shape, dx, dy, k=1):
    if shape[0] == "oval": return E(shape[1] * k + dx, shape[2] * k + dy, shape[3] * k, shape[4] * k)
    return ("poly", [(x * k + dx, y * k + dy) for x, y in shape[1]], [r * k for r in shape[2]])

CELLS = [(0, 0), (1, 0), (2, 0), (3, 0), (1, 1), (1, 2), (1, 3), (2, 3)] + \
        [(x, y) for x in range(4, 8) for y in range(4) if x in (4, 7) or y in (0, 3)]

V = []
def add(group, name, shapes, clip=None, lean=0):
    V.append(dict(group=group, name=name, shapes=shapes, clip=clip, lean=lean))

# MODULAR: you can see the parts
g = .2
add("Modular", "Three parts", [P([(0, 0), (2, 0), (2, 3), (3, 3), (3, 4), (1, 4), (1, 1), (0, 1)]), R(2 + g, 0, 4 - g, 1), R(4, 0, 8, 4), O])
add("Modular", "Twenty tiles", [R(x + .07, y + .07, x + .93, y + .93, .12) for x, y in CELLS])
add("Modular", "Twenty dots", [E(x + .5, y + .5, .43) for x, y in CELLS])
h = .08
xs, ys = [(-1, 2 - h), (2 + h, 4 - h), (4 + h, 6 - h), (6 + h, 9)], [(-1, 2 - h), (2 + h, 5)]
add("Modular", "Eight squares", [P(B, c3=0, c4=0, c5=0, c6=0, c10=0), O], clip=[R(x0, y0, x1, y1, 0) for x0, x1 in xs for y0, y1 in ys])
add("Modular", "Posts and links", [R(1, 0, 2, 4), R(4, 0, 5, 4), R(7, 0, 8, 4), R(0, 0, 1 - g, 1), R(2 + g, 0, 4 - g, 1), R(2 + g, 3, 3, 4), R(5 + g, 0, 7 - g, 1), R(5 + g, 3, 7 - g, 4)])
add("Modular", "Interlocking", [P([(0, 0), (7, 0), (7, 1), (8, 1)] + B[2:]), O])
add("Modular", "Loose O", [P(B), E(6, 2, 1.3), E(6, 2, .95)])

# MODERN: one unexpected move
add("Modern", "One round corner", [P(B, c1=2), O])
add("Modern", "Leaf", [P(B, c1=2, c3=2), O])
add("Modern", "Arch", [P([(0, 0), (8, 0), (8, 4), (7, 4), (7, 1), (5, 1), (5, 4)] + B[3:], c4=1, c5=1)])
add("Modern", "Quarter O", [P(B), P([(5, 1), (7, 1), (7, 3), (5, 3)], 0, c1=2)])
add("Modern", "Stepped", [P([(0, 0), (5, 0), (5, 1), (8, 1), (8, 5), (4, 5), (4, 1), (2, 1), (2, 3), (3, 3), (3, 4), (1, 4), (1, 1), (0, 1)]), E(6, 3, 1)])
add("Modern", "Overlap", [P(outline(block=2), c1=0, c2=0), E(6, 2, 2)])

# SLEEK: thin, long or smooth
add("Sleek", "Half weight", [P(outline(s=.5, arm=1, gap=2.5), .15), E(6, 2, 1.5)])
q = outline(s=.6, arm=1.2, gap=3, foot=1.2, H=3, block=5.4)
add("Sleek", "Long and low", [P(q, .15), R(5.4, .6, 9.6, 2.4, .9)])
add("Sleek", "Round ends", [P(B, .25, c0=.5, c11=.5, c7=.5, c8=.5, c9=1, c1=2, c2=2, c3=2, c6=.25), O])
add("Sleek", "Pipe bends", [P(B, .25, c9=1.25, c1=1.25, c2=1.25, c3=1.25), O])
add("Sleek", "Leaning", [P(B), O], lean=12)
add("Sleek", "Low profile", [P(outline(H=3)), R(5, 1, 7, 2, .5)])

# UNDERSTATED: says less
t = .2
add("Understated", "Outline", [P(B), follow(B, t), E(6, 2, 1 + t), O])
add("Understated", "Outline, solid O", [P(B), follow(B, t), O])
add("Understated", "Small O", [P(B), E(6, 2, .5)])
add("Understated", "Short arm", [P(outline(arm=.5, foot=.5)), E(5.5, 2, 1)])
w = .14
add("Understated", "Engraved", [R(0, 0, 8, 4), strip([(-.0, 1), (1, 1), (1, 4)], w), strip([(4, 4), (4, 1), (2, 1), (2, 3), (3, 3), (3, 4)], w), E(6, 2, 1 + w / 2), E(6, 2, 1 - w / 2)])
add("Understated", "Only the spaces", [R(0, 1, 1, 4), P([(2, 1), (4, 1), (4, 4), (3, 4), (3, 3), (2, 3)]), O])

# VERSATILE: built for a place
add("Versatile", "Square tile", [R(0, 0, 12, 12, 2.6), moved(P(B), 1.7, 4), moved(O, 1.7, 4)])
add("Versatile", "Round badge", [E(6, 6, 6), moved(P(B), 1.7, 4), moved(O, 1.7, 4)])
add("Versatile", "Nameplate", [R(0, 0, 11, 7, .5), moved(P(B), 1.5, 1.5), moved(O, 1.5, 1.5)])
add("Versatile", "O inside M", [P([(0, 0), (6, 0), (6, 5), (5, 5), (5, 1), (2, 1), (2, 5), (1, 5), (1, 1), (0, 1)]), E(3.5, 4, 1)])
add("Versatile", "Upright", [P([(0, 0), (5, 0), (5, 7), (1, 7), (1, 1), (0, 1)]), R(2, 1, 4, 3), E(3, 5, 1)])
add("Versatile", "Small-size cut", [P(outline(arm=.7, gap=2.6, foot=.7), .12), E(6.3, 2, 1.15)])

# TIMELESS: borrowed from things that lasted
add("Timeless", "Thick and thin", [P(outline(s=.5, v=1.3, arm=.8, gap=1.9, foot=.8, block=4.4), .08), E(6.2, 2, .9, 1.5)])
add("Timeless", "Slab serif", [P(B[:9] + [(0, 4), (0, 3), (1, 3), (1, 1), (0, 1)]), O])
gap_, n = .15, 8; p = (4 + gap_) / n
add("Timeless", "Striped", [P(B, 0), O], clip=[R(-1, k * p, 9, k * p + p - gap_, 0) for k in range(n)])
add("Timeless", "Sharp corners", [P(B, 0), O])
add("Timeless", "Eight by five", [P(outline(H=5)), E(6, 2.5, 1)])
add("Timeless", "Keyline", [P(B), follow(B, .16), follow(B, .28), E(6, 2, 1.28), E(6, 2, 1.16), O])

# MINIMAL: take something away
add("Minimal", "No foot", [P(outline(foot=0)), O])
add("Minimal", "Corner and disc", [P([(0, 0), (6, 0), (6, 1), (2, 1), (2, 5), (1, 5), (1, 1), (0, 1)]), E(4.5, 3.5, 1.5)])
add("Minimal", "Square and circle", [R(0, 0, 7, 4), R(1, 1, 3, 3), E(5, 2, 1)])
add("Minimal", "Two squares", [P(B), R(5, 1, 7, 3)])
add("Minimal", "Two bars and a disc", [R(0, 0, 1, 4), R(2, 0, 3, 4), E(6, 2, 2)])
add("Minimal", "Filled O", [P(B, c1=2, c2=2)])
add("Minimal", "Arm and O", [P([(0, 0), (5, 0), (5, 4), (1, 4), (1, 1), (0, 1)]), E(3, 2, 1)])

# INDUSTRIAL: looks made, not drawn
k = math.tan(math.pi / 8)
octo = P([(6 + x, 2 + y) for x, y in ((-k, -1), (k, -1), (1, -k), (1, k), (k, 1), (-k, 1), (-1, k), (-1, -k))], 0)
add("Industrial", "Cut corners", [chamfer(B, {0: .3, 11: .3, 1: .8, 2: .8, 3: .3, 9: .8, 7: .3, 8: .3}), octo])
add("Industrial", "Stencil", [P(B), O], clip=[R(-1, -1, 9, 5, 0), R(5.83, -1, 6.17, 5, 0), R(2.83, -1, 3.17, 2, 0)])
add("Industrial", "Heavy", [P(outline(s=1.4, arm=.9, gap=1.2, foot=.6, block=3.8)), E(5.4, 2, .75)])
add("Industrial", "Slotted", [P(outline(gap=1, foot=0, block=3)), R(4, 1, 5, 3, .5)])
add("Industrial", "Hex socket", [P(B), P([(6 + 1.15 * math.cos(math.radians(60 * i)), 2 + 1.15 * math.sin(math.radians(60 * i))) for i in range(6)], 0)])
add("Industrial", "Mounting holes", [P(B), O, E(.5, .5, .18), E(2.5, 3.5, .18), E(7.5, .5, .18), E(7.5, 3.5, .18)])


# ---------- drawing ----------
def skew(pt, v):
    return (pt[0] - pt[1] * math.tan(math.radians(v["lean"])), pt[1]) if v["lean"] else pt

def box(v):
    pts = [skew(p, v) for s in v["shapes"] for p in flat(s)]
    x, y = [p[0] for p in pts], [p[1] for p in pts]
    return min(x), min(y), max(x), max(y)

def mask(v, unit):
    """The mark as a grey picture, `unit` pixels per grid unit."""
    k = 4; x0, y0, x1, y1 = box(v); u = unit * k
    size = (math.ceil((x1 - x0) * unit) * k, math.ceil((y1 - y0) * unit) * k)
    def stack(shapes):
        im = Image.new("1", size, 0)
        for s in shapes:
            one = Image.new("1", size, 0)
            ImageDraw.Draw(one).polygon([((a - x0) * u - .5, (b - y0) * u - .5) for a, b in (skew(p, v) for p in flat(s))], fill=1)
            im = ImageChops.logical_xor(im, one)
        return im
    im = stack(v["shapes"])
    if v["clip"]: im = ImageChops.logical_and(im, stack(v["clip"]))
    return im.convert("L").resize((size[0] // k, size[1] // k), Image.BOX)

def svg(v):
    x0, y0, x1, y1 = box(v)
    c = f'<clipPath id="c"><path clip-rule="evenodd" d="{"".join(d(s) for s in v["clip"])}"/></clipPath>' if v["clip"] else ""
    extra = (' clip-path="url(#c)"' if c else "") + (f' transform="skewX(-{v["lean"]})"' if v["lean"] else "")
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{num(x0)} {num(y0)} {num(x1 - x0)} {num(y1 - y0)}">{c}'
            f'<path fill="#0a0a0c" fill-rule="evenodd"{extra} d="{"".join(d(s) for s in v["shapes"])}"/></svg>\n')

def font(size):
    return ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", size)

def fit(v, w, h):
    x0, y0, x1, y1 = box(v)
    return mask(v, min(w / (x1 - x0), h / (y1 - y0)))

def slug(i, v):
    return f"{i:02d}-" + v["name"].lower().replace(",", "").replace(" ", "-")

IDEAS = {"Modular": "You can see the parts", "Modern": "One unexpected move", "Sleek": "Thin, long or smooth",
         "Understated": "Says less", "Versatile": "Built for a place", "Timeless": "Borrowed from things that lasted",
         "Minimal": "Take something away", "Industrial": "Looks made, not drawn"}
GREY, RULE, LIGHT = (120, 120, 120), (226, 226, 226), (236, 235, 231)
NOW = dict(name="Your logo now", shapes=[P(B), O], clip=None, lean=0)

def put(im, v, cx, cy, w, h, ink=INK):
    m = fit(v, w, h); im.paste(ink, (round(cx - m.width / 2), round(cy - m.height / 2)), m)

def sheet():
    left, cw, ch, top = 400, 330, 270, 300
    im = Image.new("RGB", (left + 7 * cw + 60, top + 8 * ch + 40), "white"); D = ImageDraw.Draw(im)
    put(im, NOW, 170, 150, 200, 110); D.text((330, 150), "Your logo now", fill=GREY, font=font(28), anchor="lm")
    for row, (group, idea) in enumerate(IDEAS.items()):
        y = top + row * ch; D.line([(60, y), (im.width - 60, y)], fill=RULE, width=2)
        D.text((60, y + 72), group, fill=INK, font=font(38)); D.text((60, y + 124), idea, fill=GREY, font=font(21))
        for col, (i, v) in enumerate([(i, v) for i, v in enumerate(V, 1) if v["group"] == group]):
            x = left + col * cw + cw / 2
            put(im, v, x, y + 118, 220, 140); D.text((x, y + 228), f"{i}  {v['name']}", fill=GREY, font=font(23), anchor="mm")
    im.save(f"{HERE}/sheet.png", optimize=True)

def shortlist(marks, path):
    marks = [(None, NOW)] + marks; cw = 400
    im = Image.new("RGB", (cw * len(marks), 980), "white"); D = ImageDraw.Draw(im); D.rectangle([0, 640, im.width, 980], fill=INK)
    for n, (i, v) in enumerate(marks):
        x = n * cw + cw / 2
        D.text((x, 60), f"{i}  {v['name']}" if i else v["name"], fill=GREY, font=font(27), anchor="mm")
        put(im, v, x, 240, 280, 190); put(im, v, x, 810, 230, 150, LIGHT)
        sizes = [mask(v, h / (box(v)[3] - box(v)[1])) for h in (64, 32, 16)]
        px = x - (sum(m.width for m in sizes) + 60) / 2
        for m in sizes: im.paste(INK, (round(px), 540 - m.height), m); px += m.width + 30
    im.save(path, optimize=True)

if __name__ == "__main__":
    assert len(V) == 50, len(V)
    for f in os.listdir(f"{HERE}/svg"): os.remove(f"{HERE}/svg/{f}")
    for i, v in enumerate(V, 1):
        open(f"{HERE}/svg/{slug(i, v)}.svg", "w").write(svg(v))
    sheet(); shortlist([(i, V[i - 1]) for i in (48, 44, 8, 46, 39)], f"{HERE}/shortlist.png")
    print("50 SVGs, sheet.png and shortlist.png written")
