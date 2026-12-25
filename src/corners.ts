import { Matrix3, Vector2 } from 'three'
import { clamp, type Body } from './motion.ts'

// Insets keep rings visible. The measured range maps to the entire viewport.
export const targets = [
  [0.075, 0.105],
  [0.925, 0.105],
  [0.925, 0.895],
  [0.075, 0.895],
]
export const cornerMs = 5000
type PalmPoint = NonNullable<Body['palmPoint']>

export class Corners {
  points: Vector2[] = []
  hand = -1
  private latest?: PalmPoint
  private transform?: Matrix3
  private center = new Vector2()
  private span = new Vector2()
  constructor(public entered: number) {}
  get step() {
    return this.points.length
  }
  get complete() {
    return this.step === 4
  }
  progress(t: number) {
    return clamp((t - this.entered) / cornerMs, 0, 1)
  }
  seconds(t: number) {
    return Math.max(0, Math.ceil((this.entered + cornerMs - t) / 1000))
  }

  feed(palm: PalmPoint | undefined, t: number) {
    if (this.complete) return
    // Use the latest measured position for this corner. No stillness, ordering
    // of coordinates, minimum displacement, or center test is required.
    if (
      palm &&
      palm.time >= this.entered &&
      palm.time > (this.latest?.time ?? -Infinity)
    ) {
      this.latest = palm
    }
    if (t - this.entered < cornerMs || !this.latest) return
    this.hand = this.latest.hand
    this.points.push(new Vector2(this.latest.x, this.latest.y))
    this.latest = undefined
    this.entered = t
    if (this.complete) this.fit()
  }

  private fit() {
    const [a, b, c, d] = this.points
    this.center.copy(a).add(b).add(c).add(d).multiplyScalar(0.25)
    this.span.set((b.x + c.x - a.x - d.x) / 2, (c.y + d.y - a.y - b.y) / 2)
    // Map a perspective-skewed quadrilateral to the full display. If the
    // observations collapse onto one line, keep the measured axes that exist.
    const u = b.clone().sub(c),
      v = d.clone().sub(c)
    const w = a.clone().sub(b).add(c).sub(d)
    const g = w.cross(v) / u.cross(v),
      h = u.cross(w) / u.cross(v)
    const matrix = new Matrix3().set(
      b.x * (1 + g) - a.x,
      d.x * (1 + h) - a.x,
      a.x,
      b.y * (1 + g) - a.y,
      d.y * (1 + h) - a.y,
      a.y,
      g,
      h,
      1,
    )
    if (
      !Number.isFinite(matrix.determinant()) ||
      matrix.determinant() === 0 ||
      Math.min(1 + g, 1 + h, 1 + g + h) <= 0
    )
      return
    // The center is the intersection of the two diagonals.
    const scale = 2 + g + h
    this.center.set(
      (a.x + c.x * (1 + g + h)) / scale,
      (a.y + c.y * (1 + g + h)) / scale,
    )
    this.transform = matrix.invert()
  }

  project({ x, y }: { x: number; y: number }) {
    if (this.transform) {
      const m = this.transform.elements,
        z = m[2] * x + m[5] * y + m[8]
      if (z > 0)
        return new Vector2(
          (m[0] * x + m[3] * y + m[6]) / z,
          (m[1] * x + m[4] * y + m[7]) / z,
        )
    }
    return new Vector2(
      0.5 + (x - this.center.x) / (this.span.x || 0.32),
      0.5 + (y - this.center.y) / (this.span.y || 0.3),
    )
  }

  aim(dx: number, dy: number, width: number) {
    const p = this.project({
      x: this.center.x + dx * width * 0.75,
      y: this.center.y - dy * width,
    })
    return [clamp(2 * p.x - 1), clamp(1 - 2 * p.y)]
  }
}
