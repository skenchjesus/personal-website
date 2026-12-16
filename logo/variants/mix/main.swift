// Crosses of the armed logo (logo/mo.svg) and the soft one (logo/soft/mo.svg), 88 to 93.
// The idea: a small spur at the top left is part of most printed m's. With one wide gap after it, it makes a T;
// with a second leg, it makes an m.
// Run from this folder: swiftc -O ../ideas/shapes.swift main.swift -o /tmp/mix && /tmp/mix .
import CoreGraphics
import Foundation

/// arm: how far the top bar sticks out left. slit: gaps between the legs. foot: the little foot on the first leg.
/// feet, inner: rounding of outside and inside corners. corner: the O block's right corners. lean: sideways per unit of height.
func cross(arm: Double = 1, slit: Double = 0.75, foot: Double = 0, feet: Double, inner: Double, corner: Double, lean k: Double = 0) -> S {
  let s = (1 + k * k).squareRoot(), w = s, g = slit * s                                  // widths measured along the ground
  let x1 = 2 * k, x2 = x1 + w + g, xb = x2 + w + g, right = xb + (k > 0 ? 2 * w + 2 : 4)
  let leg = { (x: Double) -> S in poly([(x + 2 * k, 0), (x + w + 2 * k, 0), (x + w - 2 * k, 4), (x - 2 * k, 4)]) }
  let side = poly([(xb + 2 * k, 0), (xb + 2, 0), (xb + 2, 4), (xb - 2 * k, 4)])
  var body = rect(x1 + 2 * k - arm, 0, xb + 1, 1) + leg(x1) + leg(x2) + side + rect(right - 3, 0, right, 4, corner) + rect(right - 3, 0, right - 1.2, 4)
  if foot > 0 { body = body + rect(x1 - 2 * k + 0.2, 3, x1 - 2 * k + w + foot, 4) }
  return melt(soften(body, feet), inner) - disc(right - 2, 2, 1)
}
save("88-second-leg", cross(feet: 0.25, inner: 0.25, corner: 0.25))
save("89-second-leg-softer", cross(feet: 0.35, inner: 0.3, corner: 0.5))
save("90-short-arm", cross(arm: 0.6, feet: 0.3, inner: 0.3, corner: 1))
save("91-arm-and-foot", cross(slit: 1, foot: 0.5, feet: 0.25, inner: 0.22, corner: 0.25))
save("92-arm-and-foot-softer", cross(slit: 1, foot: 0.5, feet: 0.34, inner: 0.22, corner: 0.6))
save("93-85-with-the-arm", cross(feet: 0.48, inner: 0.3, corner: 1, lean: 0.2393))
// 92 without its foot. Arm, legs and gaps are now all 1 unit wide, so it sits on a plain 9 x 4 grid.
save("94-softer-no-foot", cross(slit: 1, feet: 0.34, inner: 0.22, corner: 0.6))

// ---------- 95 is the user's own drawing, traced: 94 with a small foot and a middle leg that stops halfway ----------
/// mid: the height the middle leg reaches down to. foot: how far the foot sticks out. tip: rounding of the middle leg's end.
func shortLeg(mid: Double, foot: Double, tip: Double = 0.34) -> S {
  let bar = rect(0, 0, 8, 1, 0.34) + rect(1, 0, 8, 1)
  let first = rect(1, 0.5, 2, 4, 0.34) + rect(1, 0.5, 2, 2) + (rect(1, 3, 2 + foot, 4, 0.25) - rect(0, 3, 1.5, 5)) + rect(1.4, 3, 1.6, 4)
  let middle = rect(3, 0, 4, mid, tip) + rect(3, 0, 4, 1.2)
  let box = rect(5, 0, 9, 4, 0.6) + rect(5, 0, 7, 1.2)
  let inner = melt(bar + first + box, 0.2) + melt(bar + middle + box, 0.2)
  return inner - disc(7, 2, 1) }
save("95-yours", shortLeg(mid: 2.5, foot: 0.53))
save("96-middle-meets-the-foot-line", shortLeg(mid: 3, foot: 0.53))
save("97-all-on-the-grid", shortLeg(mid: 2, foot: 1, tip: 0.25))
