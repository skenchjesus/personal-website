// Draws the four ideas, numbers 66 to 81, as SVG and PNG.
// Run from this folder:  swiftc -O shapes.swift main.swift -o /tmp/ideas && /tmp/ideas .
import Foundation
import CoreGraphics

// 66: a disc (the O) with three leaning slots of one width, which leave an M standing.
do {
  let slot = 0.36, step = 0.95, k = tan(18 * Double.pi / 180)
  let x = { (c: Double, y: Double) -> Double in c - (y - 2) * k }
  let cuts = line([(x(2 - step, 1.5), 1.5), (x(2 - step, 7), 7)], slot)
           + line([(x(2 + step, 1.5), 1.5), (x(2 + step, 7), 7)], slot)
           + line([(x(2, 2.5), 2.5), (x(2, -3), -3)], slot)
  save("66-m-folded-in-o", soften(disc(2, 2, 2) - cuts, 0.07))
}

// 67: an m, 1 unit thick, whose last leg swells into the O. The slots are half a unit.
do {
  let body = rect(0, 0, 5, 2) + rect(0, 0, 1, 4) + rect(1.5, 0, 2.5, 4)
  save("67-last-leg-swells", soften(body - rect(1, 1, 1.5, 8, 0.25) - rect(2.5, 1, 3, 8, 0.25) + disc(5, 2, 2), 0.1))
}

// 68: an m cut away to hold a solid O. All three gaps are 0.3 units.
do {
  let g = 0.3, cx = 2 + 3 * g + 0.6 + 2
  let m = rect(0, 0, cx, 4) - disc(cx, 2, 2 + g) - rect(1, 1, 1 + g, 8, g / 2) - rect(2 + g, 1, 2 + 2 * g, 8, g / 2)
  save("68-m-holds-o", soften(m, 0.08) + disc(cx, 2, 2))
}

// 69: one part, four times. Two point up (m), two point outwards (O).
do {
  let part = soften(rect(0, 1, 2, 2) + disc(1, 1, 1), 0.1), s = 2.2
  save("69-one-part-four-times", part + shift(part, s, 0) + shift(turn(part, -90, 1, 1), 0, s) + shift(turn(part, 90, 1, 1), s, s))
}

// ---------- second round, 70 to 75 ----------
/// An upright with a half-round top: w wide, 4 tall.
func dome(_ w: Double, _ r: Double = 0.08) -> S { soften(rect(0, w / 2, w, 4) + disc(w / 2, w / 2, w / 2), r) }

// 70: two leaning domes and a disc, overlapping. Each is cut back by the one in front, leaving a 0.26 gap.
do {
  let g = 0.26, pitch = 1.45
  let a = lean(dome(2, 0), 16), b = shift(a, pitch, 0), o = disc(pitch + 3, 2, 2)
  save("70-overlap", soften(a, 0.07) + soften(b - grow(a, g), 0.07) + soften(o - grow(b, g), 0.07))
}

// 71: one pill with three leaning cuts. The cuts fold the left end into an M, the right end stays whole as the O.
do {
  let g = 0.36, k = tan(18 * Double.pi / 180)
  var s = rect(0, 0, 7.2, 4, 2)
  for i in 0..<3 {
    let x = 1.33 + Double(i) * 1.14, X = { (y: Double) -> Double in x - (y - 2) * k }
    s = s - (i == 1 ? line([(X(2.6), 2.6), (X(-2), -2)], g) : line([(X(1.4), 1.4), (X(7), 7)], g))
  }
  save("71-folded-pill", soften(s, 0.07))
}

// 72: number 68, leaning. The O stays a true circle.
do {
  let g = 0.32, leg = 0.95, deg = 16.0, k = tan(deg * .pi / 180), gap = g / cos(deg * .pi / 180)
  let cx = 2 * leg + 2 * gap + 0.6 + g + 2 + 2 * k
  var m = poly([(4 * k, 0), (cx, 0), (cx, 4), (0, 4)]) - disc(cx, 2, 2 + g)
  for i in 0..<2 {
    let x = leg + gap / 2 + Double(i) * (leg + gap), X = { (y: Double) -> Double in x + (4 - y) * k }
    m = m - line([(X(1.25), 1.25), (X(7), 7)], g)
  }
  save("72-leaning-hold", soften(m, 0.07) + disc(cx, 2, 2))
}

// 73: three plain solids of one height with one gap.
save("73-three-solids", dome(2) + shift(dome(2), 2.28, 0) + disc(6.56, 2, 2))

// 74: four small discs zigzag into an M, the fifth is the O. Soft necks join them.
do {
  let r = 1.0, p = [(0.0, 2.0), (1.5, 0.0), (3.0, 2.0), (4.5, 0.0)]
  let beads = all(p.map { disc($0.0, $0.1, r) }) + disc(7.22, 1.0, 2) + line(p, 0.8)
  save("74-chain", clean(shrink(grow(melt(beads, 0.45), 0.02), 0.02)))
}

// 75: a large disc cut into an m, joined to a small o.
do {
  let k = tan(14 * Double.pi / 180)
  let cut = { (x: Double) -> S in line([(x + 0.45 * k, 1.55), (x - 5 * k, 7)], 0.36) }
  save("75-big-m-small-o", soften(melt(disc(2, 2, 2) + disc(4.75, 2.85, 1.15), 0.5) - cut(1.3) - cut(2.35), 0.06))
}

// ---------- built on 71 and 74, 76 to 81 ----------
// 76: the pill with two cuts, both from below, so it is an m and can't be an N. The O is a real hole.
do {
  let k = tan(18 * Double.pi / 180)
  let cut = { (x: Double) -> S in line([(x + 0.75 * k, 1.25), (x - 4 * k, 6)], 0.4) }
  save("76-pill-with-ring", soften(rect(0, 0, 7, 4, 2) - cut(1.55) - cut(2.8) - disc(5, 2, 1), 0.07))
}

// 77: the chain, heavier. Larger discs, closer together, joined by curves alone.
do {
  let beads = [(0.0, 2.35, 1.2), (1.5, 0.85, 1.2), (3.0, 2.35, 1.2), (4.5, 0.85, 1.2), (6.85, 1.55, 2.0)]
  save("77-heavy-chain", clean(shrink(grow(melt(all(beads.map { disc($0.0, $0.1, $0.2) }), 0.34), 0.03), 0.03)))
}

// 78: 71's folded M and 74's soft join. Two equal circles, the first folded, the second whole.
do {
  let k = tan(18 * Double.pi / 180), X = { (c: Double, y: Double) -> Double in c - (y - 2) * k }
  let cuts = line([(X(1.07, 1.4), 1.4), (X(1.07, 6), 6)], 0.36) + line([(X(2, 2.6), 2.6), (X(2, -2), -2)], 0.36) + line([(X(2.93, 1.4), 1.4), (X(2.93, 6), 6)], 0.36)
  save("78-two-circles", soften(melt(disc(2, 2, 2) + disc(5.6, 2, 2), 0.8) - cuts, 0.07))
}

// 79: one bent pipe, 0.95 thick, that ends in the O.
do {
  let w = 0.95, p = w + 0.36, r = p / 2, top = w / 2 + r, bot = 4 - w / 2 - r
  let path = [(0, 4 - w / 2)] + arc(r, top, r, 180, 360) + arc(p + r, bot, r, 180, 0) + arc(2 * p + r, top, r, 180, 360) + [(3 * p, 2)]
  save("79-one-pipe", clean(melt(line(path, w) + disc(3 * p - w / 2 + 2, 2, 2), 0.17)))
}

// 80 and 81: a round-shouldered m whose last leg is the O. Solid, then as a ring the same thickness as the legs.
func shoulders(_ gap: Double, _ soft: Double, hole: Double) -> S {
  let w = 1.0, p = w + gap, r = p / 2, top = w / 2 + r, cx = 2 * p - w / 2 + 2
  let m = line([(0, 4 - w / 2)] + arc(r, top, r, 180, 360) + [(p, 4 - w / 2)], w) + line(arc(p + r, top, r, 180, 360) + [(2 * p, 2)], w)
  let s = clean(melt(m + disc(cx, 2, 2), soft)); return hole > 0 ? s - disc(cx, 2, hole) : s
}
save("80-soft-shoulders", shoulders(0.6, 0.15, hole: 0))
save("81-soft-shoulders-ring", shoulders(0.45, 0.2, hole: 1))
