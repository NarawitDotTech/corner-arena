import { TagReader } from './apriltag.ts'
import { Quaternion, Vector3 } from 'three'
import { clamp } from './motion.ts'

// Connected red rubber patch in the mirrored frame. Covariance estimates
// the projected ellipse. Its minor axis is the direction of surface slant.
// A monocular circular face has two solutions. Continuity only picks one.
export class Face {
  previous?: Vector3
  baseline = 0
  last = -Infinity
  mask = new Uint8Array(360 * 360)
  queue = new Int32Array(360 * 360)
  read(
    data: Uint8ClampedArray,
    n: number,
    span: number,
    time: number,
    cal: boolean,
  ) {
    const face = this.scan(data, n, n, span, time, cal, false, {
      x: n / 2,
      y: n / 2,
    })
    if (face) return { ...face, dx: face.x - n / 2, dy: n / 2 - face.y }
  }

  private tag = new TagReader()
  private center?: { x: number; y: number; radius: number }
  private roll = 0
  diagnostic = 'Show red face'

  scan(
    data: Uint8ClampedArray,
    n: number,
    h: number,
    span: number,
    time: number,
    cal: boolean,
    tag: boolean,
    wrist?: { x: number; y: number },
  ) {
    if (this.mask.length < n * h) {
      this.mask = new Uint8Array(n * h)
      this.queue = new Int32Array(n * h)
    }
    const m = this.mask,
      q = this.queue
    if (tag) {
      const result = this.tag.scan(data, n, h, time, m, q)
      this.diagnostic = result ? 'Paddle detected' : 'Show AprilTag'
      return result
    }
    this.diagnostic = 'Show red face'
    const recent = time - this.last < 330 ? this.center : undefined
    for (let i = 0; i < n * h; i++) {
      const r = data[4 * i],
        g = data[4 * i + 1],
        b = data[4 * i + 2]
      m[i] = +(
        r > 43 &&
        r - g > 21 &&
        r - b > 17 &&
        r > 1.38 * g &&
        r > 1.29 * b &&
        g - b < 0.21 * r
      )
    }
    let best,
      quality = 0
    for (let i = 0; i < n * h; i++) {
      if (!m[i]) continue
      let count = 1,
        sx = 0,
        sy = 0,
        xx = 0,
        xy = 0,
        yy = 0,
        clipped = false
      q[0] = i
      m[i] = 0
      for (let j = 0; j < count; j++) {
        const a = q[j],
          x = a % n,
          y = (a / n) | 0
        if (x <= 1 || x >= n - 2 || y <= 1 || y >= h - 2) clipped = true
        if (x <= 0 || x >= n - 1 || y <= 0 || y >= h - 1) {
          clipped = true
          continue
        }
        sx += x
        sy += y
        xx += x * x
        xy += x * y
        yy += y * y
        for (const k of [a - 1, a + 1, a - n, a + n])
          if (m[k]) {
            q[count++] = k
            m[k] = 0
          }
      }
      if (count < 60) continue
      if (clipped) {
        this.diagnostic = 'Show whole paddle'
        continue
      }
      const x = sx / count,
        y = sy / count,
        dx = x - (wrist?.x ?? x),
        dy = (wrist?.y ?? y) - y
      xx = xx / count - x * x
      yy = yy / count - y * y
      xy = xy / count - x * y
      const disc = Math.hypot(xx - yy, 2 * xy)
      const radius = Math.sqrt(2 * (xx + yy + disc)),
        minor = Math.sqrt(2 * (xx + yy - disc))
      const ratio = minor / radius,
        fill = count / (Math.PI * radius * minor)
      const dist = Math.hypot(dx, dy) / radius
      if (radius < Math.max(6, span * 0.065)) {
        this.diagnostic = 'Move closer'
        continue
      }
      if (!(
        ratio > 0.29 &&
        fill > (recent ? 0.7 : 0.79) &&
        radius < span * 0.52
      ))
        continue
      const travel = recent ? Math.hypot(x - recent.x, y - recent.y) / span : 0
      const scale = recent ? radius / recent.radius : 1
      if (
        travel > 0.47 + 0.007 * (time - this.last) ||
        scale < 0.56 ||
        scale > 1.74
      )
        continue
      // Reject rectangle corners or a second attached blob beyond the fitted oval.
      const det = xx * yy - xy * xy
      let outside = 0
      for (let j = 0; j < count; j++) {
        const u = (q[j] % n) - x,
          v = Math.floor(q[j] / n) - y
        if (yy * u * u - 2 * xy * u * v + xx * v * v > 4.7 * det) outside++
      }
      if (outside > count * (recent ? 0.024 : 0.018)) continue
      // A visible wrist helps rank similar blobs. It never vetoes a face.
      const nearHand = wrist ? 1 / (1 + Math.abs(dist - 2.1)) : 0
      const rank =
        (fill * (1 + nearHand) * Math.sqrt(ratio)) /
        (1 +
          3 * travel +
          2 * Math.abs(scale - 1) +
          3 * Math.abs(radius / span - 0.2))
      if (rank > quality) {
        quality = rank
        best = {
          x,
          y,
          dx,
          dy,
          radius,
          ratio,
          axis: -0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2,
          fill,
        }
      }
    }
    if (!best) return
    const { x, y, dx, dy, ratio, radius, axis, fill } = best
    if (cal && ratio < 0.64) {
      this.diagnostic = 'Turn face to camera'
      return
    }
    this.center = { x, y, radius }
    this.diagnostic = 'Paddle detected'
    if (cal)
      this.baseline = this.baseline
        ? this.baseline * 0.83 + ratio * 0.17
        : ratio
    const tilt = Math.acos(clamp((ratio + 0.034) / (this.baseline || 1), 0, 1))
    const v = new Vector3(Math.cos(axis), Math.sin(axis), 0)
    if (
      this.previous && time - this.last < 500
        ? v.dot(this.previous) < 0
        : v.x < 0
    )
      v.negate()
    if (tilt > 0.09) this.previous = v.clone()
    this.last = time
    const normal = v.multiplyScalar(Math.sin(tilt))
    normal.z = Math.cos(tilt)
    const separation = Math.hypot(dx, dy) / radius
    // A circular patch alone has no observable roll.
    if (wrist && separation > 0.65 && separation < 5)
      this.roll = -Math.atan2(dx, dy)
    const roll = this.roll
    const z = new Vector3(0, 0, 1)
    const rotation = new Quaternion()
      .setFromUnitVectors(z, normal)
      .multiply(new Quaternion().setFromAxisAngle(z, roll))
    return {
      x,
      y,
      radius,
      q: rotation,
      time,
      confidence: clamp(fill * Math.min(1, ratio / 0.48), 0, 1),
    }
  }
}
