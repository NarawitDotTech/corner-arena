import { Quaternion, Vector3, Matrix4, Euler } from 'three'
import { clamp, type Sample, type Point } from './motion.ts'

export type Reading = { q: Quaternion; time: number; radius?: number }
export type Grip = { q: Quaternion; depth: number; tracked: boolean }

// Front camera mirrored in X. Game Y points up and negative Z points into the court.
export function palmBasis(points: Point[], side: number) {
  if (points.length !== 21) return
  const at = (k: number) => new Vector3(-points[k].x, -points[k].y, points[k].z)
  const x = at(17)
    .sub(at(5))
    .multiplyScalar(side ? 1 : -1)
  const up = at(9)
    .add(at(5))
    .add(at(17))
    .multiplyScalar(1 / 3)
    .sub(at(0))
  if (!(
    x.length() > 0.022 &&
    x.length() < 0.135 &&
    up.length() > 0.027 &&
    up.length() < 0.165
  ))
    return
  const z = x.normalize().clone().cross(up.normalize())
  if (z.length() < 0.55) return
  const y = z.normalize().clone().cross(x)
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(x, y, z),
  )
}

export function matchPalm(s: Sample, l: Point[], side: number, span: number) {
  if (!s.world?.length) return
  const dist = (a: Point, b: Point) =>
    Math.hypot(((a.x - b.x) * 4) / 3, a.y - b.y)
  const options = s.people
    .map((h, i) => ({ i, d: dist(h[0], l[15 + side]) }))
    .sort((a, b) => a.d - b.d)
  const best = options[0]
  if (!best || best.d > span * 0.38 || options[1]?.d - best.d < span * 0.12)
    return
  if (
    (l[16 - side].visibility ?? 0) > 0.5 &&
    dist(s.people[best.i][0], l[16 - side]) < best.d + 0.08 * span
  )
    return
  const q = palmBasis(s.world[best.i], side)
  if (q) return { time: s.time, q, index: best.i }
}

export class GripFilter {
  base?: Quaternion
  referenceSize = 0
  q = new Quaternion()
  last = -Infinity
  count = 0
  depth = 0
  read(input: Reading | undefined, t: number, calibrating: boolean): Grip {
    if (input && input.time > this.last && t - input.time < 240) {
      const { time, radius } = input
      const dt = clamp((time - this.last) / 1000, 0.015, 0.11)
      if (!this.base || calibrating) {
        if (!this.base) {
          this.base = input.q.clone()
          this.referenceSize = radius ?? 0
        }
        // Weight the last few frames so the final grip defines neutral,
        // even when the hand or paddle moved during the countdown.
        this.count = Math.min(4, this.count + 1)
        this.base.slerp(input.q, 1 / this.count)
        if (radius)
          this.referenceSize += (radius - this.referenceSize) / this.count
        this.q.identity()
        this.depth = 0
        this.last = time
      } else {
        const delta = input.q
          .clone()
          .multiply(this.base.clone().invert())
          .normalize()
        if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w)
        // Reject reversed normals. Limit swing and roll in the neutral grip frame.
        if (delta.w > 0.48) {
          const e = new Euler().setFromQuaternion(delta, 'YXZ')
          const bounded = new Quaternion().setFromEuler(
            new Euler(
              clamp(e.x, -0.83, 0.83),
              clamp(e.y, -0.98, 0.98),
              clamp(e.z, -1.29, 1.29),
              'YXZ',
            ),
          )
          const angle = this.q.angleTo(bounded)
          if (angle > 0.043)
            this.q.rotateTowards(
              bounded,
              Math.min(
                6.6 * dt,
                (angle - 0.024) * (1 - Math.exp(-(6 + 42 * angle) * dt)),
              ),
            )
          if (radius && this.referenceSize) {
            const d = radius / this.referenceSize - 1
            const target = clamp(
              (d - Math.sign(d) * Math.min(0.035, Math.abs(d))) * 3.9,
            )
            this.depth += (target - this.depth) * (1 - Math.exp(-12 * dt))
          }
          this.last = time
        }
      }
    }
    // A lost palm cannot create a stroke or flip the bat. Hold briefly, then level it.
    if (t - this.last > 340) {
      this.q.rotateTowards(new Quaternion(), 0.065)
      this.depth *= 0.86
    }
    return {
      q: this.q.clone(),
      depth: this.depth,
      tracked: t - this.last <= 250,
    }
  }
}
