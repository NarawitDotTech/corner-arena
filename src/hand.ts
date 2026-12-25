import { clamp, type Point } from './motion.ts'
export type Shape = 'open' | 'closed' | 'partial'
export type Palm = {
  x: number
  y: number
  hand: number
  time: number
  shape: Shape
}

// Compare straight-line length with the path through each finger's joints.
// World landmarks avoid foreshortening when the palm turns toward the lens.
export function shape(points: Point[]): Shape {
  const distance = (i: number, j: number) =>
    Math.hypot(
      points[i].x - points[j].x,
      points[i].y - points[j].y,
      points[i].z - points[j].z,
    )
  let extended = 0,
    folded = 0
  if (points.length !== 21) return 'partial'
  for (const i of [5, 9, 13, 17]) {
    const arc =
      distance(i, i + 1) + distance(i + 1, i + 2) + distance(i + 2, i + 3)
    if (arc < 0.022) continue
    const straight = distance(i, i + 3) / arc
    const reach = distance(0, i + 3) / distance(0, i)
    if (straight > 0.88 && reach > 1.32) extended++
    if (straight < 0.74 && reach < 1.32) folded++
  }
  return extended >= 3 ? 'open' : folded >= 3 ? 'closed' : 'partial'
}

export function palmCenter(points: Point[]) {
  // Halfway from wrist to the knuckle line. Curling fingers won't move it.
  const axis = (k: 'x' | 'y') =>
    0.5 * points[0][k] +
    0.125 * (points[5][k] + points[9][k] + points[13][k] + points[17][k])
  return { x: 1 - axis('x'), y: axis('y') }
}

export class PalmFilter {
  last?: Palm
  pending?: Palm
  read(next: Palm, span: number) {
    const old = this.last
    const dt = old ? next.time - old.time : Infinity
    if (dt <= 0) return
    if (old && old.hand === next.hand && dt <= 210) {
      const dx = next.x - old.x,
        dy = next.y - old.y
      const travel = Math.hypot(dx / 0.75, dy) / span
      if (
        travel > 0.38 + dt * 0.009 &&
        (!this.pending ||
          Math.hypot(next.x - this.pending.x, next.y - this.pending.y) >
            span * 0.42)
      ) {
        this.pending = next
        return
      }
      const gain =
        1 - Math.exp(-dt * clamp(0.007 + travel * travel * 2.5, 0.007, 0.18))
      next = { ...next, x: old.x + dx * gain, y: old.y + dy * gain }
    }
    this.pending = undefined
    return (this.last = next)
  }
}
