// The drawn alphabets. Everything is in the logo's units: the logo is 8 wide and 4 tall, its strokes are 1.
// y = 0 is the top of a small letter, y = X is the line the letters stand on.
import CoreGraphics
import Foundation

/// Round every corner, inside and out, by r. The logo's r is 0.25.
func fin(_ s: S, _ r: Double) -> S { r > 0 ? soften(melt(s, r), r) : s }

infix operator **: MultiplicationPrecedence
func ** (a: S, b: S) -> S { a.intersection(b, using: .winding) }   // the part two shapes share

/// One recipe for a family of block letters.
struct Block {
  var X = 4.0          // height of a small letter
  var v = 1.0, h = 0.8 // thickness of upright and flat strokes
  var c = 2.0          // width of the space inside a letter
  var inset = -1.0     // where sideways cuts start (default: after the upright)
  var up = 1.8, dn = 1.8
  var r = 0.25
  var hole = 1.0       // radius of the round O, 0 for a square one
  var arm = 0.0, foot = 0.0   // the logo's two extras, given to i, l, m, h, r
  var W: Double { 2 * v + c }
  var g: Double { (X - 3 * h) / 2 }
  var i0: Double { inset < 0 ? v : inset }

  func raw(_ ch: Character) -> S {
    let box = rect(0, 0, W, X), far = 60.0
    let lift = max(h * 0.75, 2 * r + 0.06), dot = { (x: Double) -> S in rect(x, -lift - v, x + v, -lift) }
    let armed = { (s: S, top: Double) -> S in arm > 0 ? s + rect(-arm, top, v, top + h) : s }
    switch ch {
    case "m": return armed(rect(0, 0, 3 * v + 2 * c, X) - rect(v, h, v + c, far) - rect(2 * v + c, h, 2 * v + 2 * c, far), 0) + (foot > 0 ? rect(0, X - h, v + foot, X) : rect(0, 0, v, h))
    case "i": return armed(rect(0, 0, v, X), 0) + dot(0) + (foot > 0 ? rect(0, X - h, v + foot, X) : rect(0, 0, v, h))
    case "l": return armed(rect(0, -up, v, X), -up) + (foot > 0 ? rect(0, X - h, v + foot, X) : rect(0, 0, v, h))
    case "c": return box - rect(i0, h, far, X - h)
    case "h": return armed((rect(0, 0, W, X) - rect(v, h, v + c, far)) + rect(0, -up, v, X), -up)
    case "a": return box - rect(-1, h, W - i0, h + g) - rect(i0, 2 * h + g, W - i0, X - h)
    case "e": return box - rect(i0, h, W - i0, h + g) - rect(i0, 2 * h + g, far, X - h)
    case "o": return hole > 0 ? box : box - rect(v, h, v + c, X - h)
    case "t": let a = max(0.75 * v, arm); return rect(a, -up * 0.7, a + v, X) + rect(0, 0, 2 * a + v, h) + rect(a, X - h, 2 * a + v, X)
    case "w": let a = max(0.75 * v, arm), p = v + max(0.9 * c, 0.9); return rect(a, -up * 0.7, a + v, X) + rect(a + p, -up * 0.7, a + p + v, X) + rect(0, 0, 2 * a + p + v, h) + rect(a + p, X - h, 2 * a + p + v, X)
    case "g": return (box - rect(i0, h, W - i0, X - h)) + rect(W - v, 0, W, X + dn) + rect(0, X + dn - h, W, X + dn)
    case "r": return armed(rect(0, 0, v, X) + rect(0, 0, v + max(0.55 * c, 0.5 * v), h), 0)
    // capitals, all drawn to the same height X
    case "M": return rect(0, 0, 3 * v + 2 * c, X) - rect(v, h, v + c, far) - rect(2 * v + c, h, 2 * v + 2 * c, far)
    case "I": return rect(0, 0, v, X)
    case "C": return box - rect(i0, h, far, X - h)
    case "H": return box - rect(v, -1, v + c, (X - h) / 2) - rect(v, (X + h) / 2, v + c, far)
    case "A": let q = min(1.5, W / 2 - 0.05, max(v, h) + 0.55 * g), inner = max(q - max(v, h), 0)      // arched on top, so it can't be taken for an R
      return (rect(0, 0, W, X, q) + rect(0, X / 2, W, X)) - (rect(v, h, v + c, h + g, inner) + rect(v, h + g * 0.6, v + c, h + g)) - rect(v, 2 * h + g, v + c, far)
    case "E": return box - rect(i0, h, far, h + g) - rect(i0, 2 * h + g, far, X - h)
    case "L": return rect(0, 0, v, X) + rect(0, X - h, W * 0.92, X)
    case "O": return hole > 0 ? box : box - rect(v, h, v + c, X - h)
    case "T": return rect(0, 0, W, h) + rect((W - v) / 2, 0, (W + v) / 2, X)
    case "G": return (box - rect(i0, h, far, X - h)) + rect(W - v, h + g, W, X) + rect(W / 2, h + g, W, 2 * h + g)
    case "R": let low = 2 * h + g, q = min(0.9, low / 2), mid = 1.5 * h + g, d = 0.62 * v + 0.12      // a round-cornered bowl on a leg, with a notch between
      let body = rect(0, 0, 1.5, X) + rect(0.5, 0, W, low, q) + rect(W - v, mid, W, X) + rect(0, h + g, W - d, low)
      let hole = rect(v, h, v + c, h + g, max(q - max(v, h), 0)) + rect(v, h, v + c * 0.6, h + g)
      return body - hole - rect(v, low, v + c, far) - poly([(W + 0.4, mid - 0.95), (W - d, mid - 0.08), (W - d, mid + 0.08), (W + 0.4, mid + 0.5)])
    default: return rect(0, 0, 0.1, 0.1) }
  }
  func glyph(_ ch: Character) -> S {
    var s = fin(raw(ch), r)
    if hole > 0, ch == "o" || ch == "O" { s = s - disc(W / 2, X / 2, hole) }
    return s
  }
}

/// Solid letters where every closed space is a round hole, like the logo's O.
struct Holes {
  var X = 4.0, W = 3.9, v = 1.05, hole = 0.95, slit = 0.5, up = 1.7, dn = 1.7, r = 0.2
  func glyph(_ ch: Character) -> S {
    let cx = W / 2, cy = X / 2, box = rect(0, 0, W, X), slot = { (x: Double) -> S in line([(x, 1 + slit / 2), (x, 60)], slit, cap: .round) }
    let body: S, cuts: S?
    switch ch {
    case "m": body = rect(0, 0, 3 * v + 2 * slit, X); cuts = slot(v + slit / 2) + slot(2 * v + 1.5 * slit)
    case "i": body = rect(0, 0, v, X) + disc(v / 2, -1.15, 0.65); cuts = nil
    case "l": body = rect(0, -up, v, X); cuts = nil
    case "h": body = rect(0, 0, 2 * v + slit + 0.4, X) + rect(0, -up, v, X); cuts = slot(v + slit / 2 + 0.1)
    case "c": body = box; cuts = disc(cx, cy, hole) + rect(cx, cy - hole * 0.55, 60, cy + hole * 0.55)
    case "e": body = box; let m = cy + hole * 0.12, s = slit * 0.8; cuts = disc(cx, cy, hole) ** rect(-1, -1, 60, m - 0.1) + line([(cx - hole * 0.45, m + 0.45 + s / 2), (60, m + 0.45 + s / 2)], s)
    case "a": body = rect(cx, 0, W, X) + disc(cx, cy, X / 2) ** rect(-1, -1, cx + 0.1, X + 1); cuts = disc(cx, cy, hole)
    case "o": body = box; cuts = disc(cx, cy, hole)
    case "t": body = rect(0.7, -up * 0.75, 0.7 + v, X) + rect(0, 0, 1.4 + v, 1); cuts = nil
    case "g": body = box + rect(W - v, 0, W, X + dn) + rect(0.3, X + dn - 0.95, W, X + dn); cuts = disc(cx, cy, hole)
    case "r": body = rect(0, 0, v, X) + rect(0, 0, v + 1, 1); cuts = nil
    default: body = box; cuts = nil }
    let b = fin(body, r); return cuts == nil ? b : soften(b - cuts!, 0.08) }
}

/// Letters made of small squares or dots, 5 rows tall, with two more above and below.
let bits: [Character: [String]] = [
  "m": ["", "", "#####", "#.#.#", "#.#.#", "#.#.#", "#.#.#"], "i": ["#", "", "#", "#", "#", "#", "#"], "c": ["", "", "####", "#...", "#...", "#...", "####"],
  "h": ["#...", "#...", "####", "#..#", "#..#", "#..#", "#..#"], "a": ["", "", "####", "...#", "####", "#..#", "####"], "e": ["", "", "####", "#..#", "####", "#...", "####"],
  "l": ["#", "#", "#", "#", "#", "#", "#"], "o": ["", "", "####", "#..#", "#..#", "#..#", "####"], "t": [".#.", ".#.", "###", ".#.", ".#.", ".#.", ".##"],
  "g": ["", "", "####", "#..#", "#..#", "#..#", "####", "...#", "####"], "r": ["", "", "###", "#..", "#..", "#..", "#.."]]
func bitmap(_ ch: Character, _ cell: (Double, Double) -> S) -> S {
  let m = CGMutablePath(); for (y, row) in bits[ch]!.enumerated() { for (x, c) in row.enumerated() where c == "#" { m.addPath(cell(Double(x), Double(y) - 2)) } }; return m }

/// Round letters: the O is a ring, and everything else borrows its curve.
struct Ring {
  var X = 4.0, w = 1.0, up = 1.8, dn = 1.8, r = 0.0
  var gap = 0.0        // stencil cuts, 0 for none
  var mouth = 0.62     // how far C opens
  func arch(_ x: Double, _ wid: Double) -> S {
    let a = (wid - w) / 2; return line([(x + w / 2, X)] + arc(x + wid / 2, w / 2 + a, a, 180, 360) + [(x + wid - w / 2, X)], w, cap: .butt) }
  func raw(_ ch: Character) -> S {
    let R = X / 2, ring = disc(R, R, R) - disc(R, R, R - w), n = X * 0.86
    switch ch {
    case "m": return arch(0, n * 0.92) + arch(n * 0.92 - w, n * 0.92) + rect(0, 0, w, X)
    case "i": return rect(0, 0, w, X) + disc(w / 2, -0.55 * w - 0.62 * w, 0.62 * w)
    case "l": return rect(0, -up, w, X)
    case "h": return rect(0, -up, w, X) + arch(0, n)
    case "c": return ring - poly([(R, R), (X + 3, R - (3 + R) * mouth), (X + 3, R + (3 + R) * mouth)])
    case "e":
      let ri = R - w, b = min(0.42 * w, 0.42 * ri + 0.05), d = min(b + max(0.36, 0.5 * ri), 0.97 * ri)   // half the bar, depth of the mouth
      return (ring - rect(R + (ri * ri - d * d).squareRoot(), R, X + 1, R + d)) + (rect(R, R - b, X + 1, R + b) ** disc(R, R, R)) + rect(w / 2, R - b, R + 0.1, R + b)
    case "a": return ring + rect(X - w, 0, X, X)
    case "o": return ring
    case "t": let a = 0.8 * w + 0.12 * X; return rect(a, -up * 0.75, a + w, X) + rect(0, 0, 2 * a + w, w * 0.92)
    case "g": let b = X + dn - R; return ring + rect(X - w, 0, X, b) + line(arc(R, b, R - w / 2, 0, 140), w, cap: .butt)
    case "r": return rect(0, 0, w, X) + (arch(0, n) - rect(n * 0.68, -1, n + 1, X + 1) - rect(0, n * 0.5, n + 1, X + 1))
    default: return rect(0, 0, 0.1, 0.1) }
  }
  func glyph(_ ch: Character) -> S {
    var s = r > 0 ? soften(raw(ch), r) : raw(ch)
    if gap > 0 { let R = X / 2
      switch ch {
      case "o": s = s - rect(R - gap / 2, -1, R + gap / 2, X + 1)
      case "a", "g": s = s - rect(X - w - gap, -1, X - w, X + (ch == "g" ? 0 : 1))
      case "h", "r": s = s - rect(w, -1, w + gap, X + 1)
      case "m": s = s - rect(w, -1, w + gap, X + 1) - rect(X * 0.86 * 0.92, -1, X * 0.86 * 0.92 + gap, X + 1)
      case "e": s = s - rect(-1, R - w * 0.42 - gap, R, R - w * 0.42)
      default: break } }
    return s }
}

/// Measures how far each side of a letter sits back from its edge, at 14 heights, so gaps can be evened out by eye-area.
final class Shape { let s: S; let left: [Double], right: [Double], lo: Double, hi: Double
  init(_ s: S, _ y0: Double, _ y1: Double) { self.s = s; let b = s.boundingBoxOfPath; lo = Double(b.minX) / U; hi = Double(b.maxX) / U
    var l: [Double] = [], r: [Double] = []
    for k in 0..<14 { let y = y0 + (y1 - y0) * (Double(k) + 0.5) / 14, q = s.intersection(rect(-80, y, 80, y + 0.03), using: .winding)
      if q.isEmpty { l.append(9); r.append(9) } else { let c = q.boundingBoxOfPath; l.append(Double(c.minX) / U - lo); r.append(hi - Double(c.maxX) / U) } }
    left = l; right = r } }

/// Set a word: gap is the space between two straight sides; open or round sides are pulled closer.
func word(_ t: String, gap: Double, X: Double, space: Double = 2.4, pull: Double = 0.55, _ g: (Character) -> S) -> S {
  var cache: [Character: Shape] = [:], x = 0.0, prev: Shape?, out: [S] = []
  for ch in t {
    if ch == " " { x += space; prev = nil; continue }
    let a = cache[ch] ?? Shape(g(ch), 0, X); cache[ch] = a
    if let p = prev { let open = zip(p.right, a.left).map { min($0 + $1, 2.2) }, mean = open.reduce(0, +) / 14, tight = open.min()!
      x += max(gap - pull * mean, gap * 0.62 - tight) }
    out.append(shift(a.s, x - a.lo, 0)); x += a.hi - a.lo; prev = a }
  let m = CGMutablePath(); out.forEach { m.addPath($0) }; return m }
func width(_ s: S) -> Double { Double(s.boundingBoxOfPath.width) / U }
func scaled(_ s: S, _ k: Double) -> S { var t = CGAffineTransform(scaleX: k, y: k); return s.copy(using: &t)! }
