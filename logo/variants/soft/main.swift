// The pill logo (logo/pill) as a rounded rectangle with softer cuts. Numbers carry on from the other sketches.
// Run from this folder: swiftc -O ../ideas/shapes.swift main.swift -o /tmp/soft && /tmp/soft .
import CoreGraphics
import Foundation

/// corner: radius of the four outer corners. feet: how round the bottoms of the legs are (0.5 is fully round).
/// heel: radius of the bottom left corner, where the first leg stands (default: same as the others).
/// cut: width of the slits. lean: how far they move sideways per unit of height.
func mark(corner: Double, feet: Double, cut: Double = 0.5, lean k: Double = 0.25, len: Double = 8, leg: Double = 1, hole: Double = 1, heel: Double = -1) -> S {
  let c = 1 / (1 + k * k).squareRoot(), cx = len - 2
  let right = cx - hole - 1 - cut / 2 / c, left = right - (leg + cut) / c          // where each slit sits at half height
  let slit = { (x: Double) -> S in line([(x + (1 - cut / 2) * k, 1 + cut / 2), (x - 5 * k, 7)], cut) }
  let box = heel < 0 ? rect(0, 0, len, 4, corner) : rect(0, 0, len, 4, corner) + rect(0, 2, 3, 4, heel)
  return soften(box - slit(left) - slit(right), feet) - disc(cx, 2, hole)
}
save("82-soft-feet", mark(corner: 1, feet: 0.25))
save("83-round-feet", mark(corner: 1, feet: 0.48))
save("84-rounder-box", mark(corner: 1.4, feet: 0.48, len: 8.4))
save("85-wide-slits", mark(corner: 1, feet: 0.48, cut: 0.75, len: 8.5))
save("86-upright", mark(corner: 1, feet: 0.48, cut: 0.6, lean: 0, len: 7.2, heel: 0.5))
save("87-squarer-box", mark(corner: 0.6, feet: 0.48, cut: 0.6, len: 8))
