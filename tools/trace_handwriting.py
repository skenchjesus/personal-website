"""Turn a photo of handwriting into a clean SVG drawing for the site (like name.svg).

  python3 tools/trace_handwriting.py photo.jpg --box 470,510,1560,700 --out name.svg

--box     the part of the photo to use: left,top,right,bottom in the photo's pixels
--level   straighten the writing so it sits flat (on by default; --no-level to keep the tilt)
--rotate  rotate by this many degrees instead (positive = counter-clockwise)
--weight  how bold to make it: stroke thickness / letter height. Each photo's pen and distance differ, so
          the strokes are thickened just enough to reach this (0.178 matches your name)
--grow    or thicken every stroke by exactly this many photo pixels instead
--boost   thicken one part some more, for a letter the pen went over more lightly: from,to,px
          (from and to are columns of the box, in photo pixels; repeat --boost for more parts).
          Your name uses --boost 0,105,1.8 to bring its M up to the other letters.
--kern    move everything right of a point sideways, to close up (or open) one gap: at,by
          (at: a point in the gap, measured across the drawing as it comes out WITHOUT any --kern;
          by: how far, negative = closer, in the drawing's units). Repeat for more gaps.
          Your name uses --kern 105,-10.5 --kern 169,-12.5 --kern 226,-8 --kern 802,-23 (M-I, I-C, C-H, I-G)
          --kern 507,-47.2 (the space between the two names).

The SVG records its letter height (data-cap, in the drawing's own units), so the site can show
words from different photos at the same letter size.

How it works: the paper's uneven lighting is evened out, anything darker than the paper around it
counts as ink, tiny specks are dropped, and the edge of the ink is traced with "marching squares"
(walk the pixel grid and draw the line where ink turns to paper). The outline is then simplified
and smoothed into curves.

Best results: a thick black felt-tip on white paper, in even daylight, photographed straight on.
"""
import argparse
import itertools
import math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument("photo")
ap.add_argument("--box", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--level", action=argparse.BooleanOptionalAction, default=True)
ap.add_argument("--rotate", type=float, default=None)
ap.add_argument("--weight", type=float, default=0.178)
ap.add_argument("--grow", type=float, default=None)
ap.add_argument("--boost", action="append", default=[])
ap.add_argument("--kern", action="append", default=[])
ap.add_argument("--preview", default=None, help="also save a big black-on-white PNG of the result")
args = ap.parse_args()

UP = 3         # trace at 3x the photo's resolution, for smoother curves
LEVEL = 0.46   # how much ink counts as the edge (lower = slightly bolder)
SMOOTH = 1.5   # how much the edge is softened before tracing (in photo pixels)

x0, y0, x1, y1 = map(int, args.box.split(","))
photo = Image.open(args.photo).convert("L")


def ink_of(img):
    g = np.asarray(img, dtype=np.float64)
    # even out the paper: photos are always lighter on one side
    bg = ndimage.gaussian_filter(ndimage.maximum_filter(g, size=31), 12)
    # ink amount 0..1 (paper texture is well under 40 darker than the paper around it, pen ink well over 100)
    return np.clip((bg - g - 40) / 70, 0, 1)


def letters(ink):
    """the big pieces of ink (letters, mostly), each as (pixel rows, pixel columns)"""
    lab, n = ndimage.label(ink > 0.5)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        m = lab[sl] == i
        if m.sum() >= 120:
            ys, xs = np.nonzero(m)
            out.append((ys + sl[0].start, xs + sl[1].start))
    return out


def tilt(ink):
    """how many degrees the writing climbs (fit through the tops and the bottoms of the letters,
    taking the middle of all pairwise slopes, so one long leg or a flicked tail can't skew it)"""
    pts_top, pts_bot = [], []
    for ys, xs in letters(ink):
        cx = xs.mean()
        pts_top.append((cx, ys.min()))
        pts_bot.append((cx, ys.max()))
    slopes = []
    for pts in (pts_top, pts_bot):
        for (xa, ya), (xb, yb) in itertools.combinations(pts, 2):
            if abs(xb - xa) > 60:
                slopes.append((yb - ya) / (xb - xa))
    return -math.degrees(math.atan(np.median(slopes))) if slopes else 0.0


# straighten: rotate the whole photo about the middle of the box, then cut the box out
angle = args.rotate
if angle is None and args.level:
    angle = tilt(ink_of(photo.crop((x0, y0, x1, y1))))
if angle:
    paper = int(np.median(np.asarray(photo.crop((x0, y0, x1, y1)))))
    photo = photo.rotate(-angle, resample=Image.BICUBIC, center=((x0 + x1) / 2, (y0 + y1) / 2), fillcolor=paper)
ink = ink_of(photo.crop((x0, y0, x1, y1)))

# drop specks: keep only pieces big enough to be pen strokes
lab, n = ndimage.label(ink > 0.5)
sizes = ndimage.sum(np.ones_like(ink), lab, range(1, n + 1))
keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 120])
ink *= ndimage.binary_dilation(keep, iterations=4)

# measure the writing: how tall the letters are (the middle letter height, so one tall flourish
# doesn't count) and how thick the pen line is (twice the distance from a stroke's centre to its edge)
m = ink > 0.5
lab = ndimage.label(m)[0]
big = [sl for i, sl in enumerate(ndimage.find_objects(lab), 1) if sl is not None and (lab[sl] == i).sum() >= 120]
cap = float(np.median([sl[0].stop - sl[0].start for sl in big]))
base = float(np.median([sl[0].stop for sl in big]))  # where most letters end: the line they sit on
dist = ndimage.distance_transform_edt(m)
centre = (dist == ndimage.maximum_filter(dist, 3)) & (dist > 1)
stroke = float(2 * np.median(dist[centre]))

# thicken the strokes, like a broader pen: by --grow, or just enough to reach --weight
# (growing by g adds 2g to both the stroke and the letter height: (stroke + 2g) / (cap + 2g) = weight)
grow = args.grow if args.grow is not None else max(0.0, (args.weight * cap - stroke) / (2 * (1 - args.weight)))
if grow > 0.05:
    r = int(math.ceil(grow))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    ink = ndimage.grey_dilation(ink, footprint=(xx * xx + yy * yy) <= grow ** 2)
cap += 2 * grow
base += grow

# thicken the --boost parts some more (only within their columns, so the letters beside them
# stay as they are; leave a little paper on each side of the letter you pick)
for b in args.boost:
    bx0, bx1, extra = (float(v) for v in b.split(","))
    r = int(math.ceil(extra))
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    thick = ndimage.grey_dilation(ink, footprint=(xx * xx + yy * yy) <= extra ** 2)
    cols = slice(max(0, int(bx0)), int(bx1))
    ink[:, cols] = thick[:, cols]

# upsample, soften a touch, pad so every outline closes
z = np.pad(ndimage.gaussian_filter(ndimage.zoom(ink, UP, order=3), SMOOTH * UP), 2)

# marching squares: for each 2x2 group of pixels, which of its corners are ink decides which of its
# sides the outline crosses (and where along each side, by how dark the two ends are)
inside = z > LEVEL
case = inside[:-1, :-1] * 8 + inside[:-1, 1:] * 4 + inside[1:, 1:] * 2 + inside[1:, :-1] * 1
SEG = {1: [("L", "B")], 2: [("B", "R")], 3: [("L", "R")], 4: [("T", "R")], 6: [("T", "B")],
       7: [("T", "L")], 8: [("T", "L")], 9: [("T", "B")], 11: [("T", "R")], 12: [("L", "R")],
       13: [("B", "R")], 14: [("L", "B")]}


def point(key):
    kind, i, j = key
    if kind == "h":
        a, b = z[i, j], z[i, j + 1]
        return (j + (LEVEL - a) / (b - a), i)
    a, b = z[i, j], z[i + 1, j]
    return (j, i + (LEVEL - a) / (b - a))


adj = {}
for i, j in zip(*[v.tolist() for v in np.nonzero((case > 0) & (case < 15))]):
    c = int(case[i, j])
    E = {"T": ("h", i, j), "B": ("h", i + 1, j), "L": ("v", i, j), "R": ("v", i, j + 1)}
    if c in (5, 10):  # two opposite corners: the middle decides whether they join
        mid = (z[i, j] + z[i, j + 1] + z[i + 1, j] + z[i + 1, j + 1]) / 4 > LEVEL
        segs = [("T", "L"), ("B", "R")] if (c == 5) == mid else [("T", "R"), ("L", "B")]
    else:
        segs = SEG[c]
    for a, b in segs:
        adj.setdefault(E[a], []).append(E[b])
        adj.setdefault(E[b], []).append(E[a])

loops, seen = [], set()
for start in adj:
    if start in seen:
        continue
    loop, prev, cur = [start], None, start
    seen.add(start)
    while True:
        nxt = [k for k in adj[cur] if k != prev]
        if not nxt or nxt[0] == start or nxt[0] in seen:
            break
        seen.add(nxt[0])
        loop.append(nxt[0])
        prev, cur = cur, nxt[0]
    if len(loop) > 8:
        loops.append(np.array([point(k) for k in loop]) / UP - 2 / UP)


def area(p):
    return 0.5 * (np.dot(p[:, 0], np.roll(p[:, 1], -1)) - np.dot(p[:, 1], np.roll(p[:, 0], -1)))


def simplify(p, eps):  # Ramer-Douglas-Peucker: drop points that barely change the line
    keep = np.zeros(len(p), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        s = p[b] - p[a]
        d = np.abs(s[0] * (p[a + 1:b, 1] - p[a, 1]) - s[1] * (p[a + 1:b, 0] - p[a, 0])) / (np.hypot(*s) or 1e-9)
        k = int(np.argmax(d))
        if d[k] > eps:
            keep[a + 1 + k] = True
            stack += [(a, a + 1 + k), (a + 1 + k, b)]
    return p[keep]


loops = [l for l in loops if abs(area(l)) > 6]
allp = np.vstack(loops)
lo, hi = allp.min(0) - 1.5, allp.max(0) + 1.5

# --kern: slide every outline whose middle lies right of a gap point (each outline is a letter's
# edge, or the edge of a hole inside one, so whole letters move together)
if args.kern:
    kerns = [tuple(float(v) for v in k.split(",")) for k in args.kern]
    mids = [l[:, 0].mean() - lo[0] for l in loops]  # (where each sat before any moving)
    for k, l in enumerate(loops):
        l[:, 0] += sum(by for at, by in kerns if mids[k] > at)
    allp = np.vstack(loops)
    lo, hi = allp.min(0) - 1.5, allp.max(0) + 1.5
w, h = hi - lo

num = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
paths = []
for l in loops:
    l = l - lo
    far = int(np.argmax(np.hypot(*(l - l[0]).T)))
    q = np.vstack([simplify(l[: far + 1], 0.12), simplify(np.vstack([l[far:], l[:1]]), 0.12)[1:-1]])
    if len(q) < 3:
        continue
    # smooth: each kept point steers a curve that passes through the midpoints between points
    mids = (q + np.roll(q, -1, 0)) / 2
    d = f"M{num(mids[-1][0])} {num(mids[-1][1])}" + "".join(
        f"Q{num(p[0])} {num(p[1])} {num(m[0])} {num(m[1])}" for p, m in zip(q, mids))
    paths.append(d + "Z")

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.1f} {h:.1f}" '
       f'data-cap="{cap:.1f}" data-base="{base - lo[1]:.1f}"><path fill-rule="evenodd" d="{"".join(paths)}"/></svg>\n')
open(args.out, "w").write(svg)
print(f"{args.out}: rotated {angle or 0:+.2f} deg, thickened {grow:.1f}px, {len(paths)} outlines, "
      f"w {w:.0f} h {h:.0f} cap {cap:.1f} base {base - lo[1]:.1f}, {len(svg) / 1024:.1f} KB")

if args.preview:
    S = 2
    m = np.zeros((int(h * S), int(w * S)), bool)
    for l in loops:
        t = Image.new("1", (m.shape[1], m.shape[0]), 0)
        ImageDraw.Draw(t).polygon([tuple(v) for v in (l - lo) * S], fill=1)
        m ^= np.asarray(t)
    Image.fromarray(np.where(m, 20, 250).astype(np.uint8)).save(args.preview)
