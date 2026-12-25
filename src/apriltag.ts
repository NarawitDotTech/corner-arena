import { Euler, Quaternion } from 'three'

// Single-code AprilTag 16h5 ID 0 decoder. Input is already mirrored.
// Sample the original pattern by reversing columns, including after rotation.
const code = ['0010', '0011', '0001', '1011']
type XY = { x: number; y: number }

function decode(
  gray: Uint8Array,
  w: number,
  h: number,
  corners: XY[],
  time: number,
) {
  // Homography from unit square into detected black border.
  const [a, b, c, d] = corners
  const ex = a.x - b.x + c.x - d.x,
    ey = a.y - b.y + c.y - d.y
  const bx = b.x - c.x,
    by = b.y - c.y,
    dx = d.x - c.x,
    dy = d.y - c.y
  const det = bx * dy - by * dx
  if (Math.abs(det) < 96) return
  const g = (ex * dy - ey * dx) / det,
    k = (bx * ey - by * ex) / det
  if (Math.max(Math.abs(g), Math.abs(k)) > 0.5) return
  function project(u: number, v: number) {
    const s = u * (1 + g),
      t = v * (1 + k),
      z = 1 + g * u + k * v
    return {
      x: ((1 - u - v) * a.x + s * b.x + t * d.x) / z,
      y: ((1 - u - v) * a.y + s * b.y + t * d.y) / z,
    }
  }
  let black = 0,
    white = 0
  const cells = []
  for (let y = -1; y <= 6; y++)
    for (let x = -1; x <= 6; x++) {
      const p = project((x + 0.5) / 6, (y + 0.5) / 6)
      if (p.x < 0 || p.y < 0 || p.x >= w - 1 || p.y >= h - 1) return
      const l = gray[Math.round(p.y) * w + Math.round(p.x)]
      if (x === -1 || y === -1 || x === 6 || y === 6) white += l
      else if (!x || !y || x === 5 || y === 5) black += l
      cells.push(l)
    }
  black /= 20
  white /= 28
  if (white - black < 37) return
  const cutoff = (white + black) / 2
  let errors = 0
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const edge = Math.min(x, y, 7 - x, 7 - y)
      const expected = edge === 0 || (edge >= 2 && code[y - 2][5 - x] === '1')
      if (cells[y * 8 + x] > cutoff !== expected) {
        if (edge >= 2) return // require exact ID
        if (++errors > 3) return
      }
    }
  const { x, y } = project(0.5, 0.5)
  const length = (p: XY, q: XY) => Math.hypot(p.x - q.x, p.y - q.y)
  const horizontal = (length(a, b) + length(c, d)) / 2
  const vertical = (length(b, c) + length(d, a)) / 2
  if (Math.min(horizontal, vertical) < 12) return
  // Opposing side foreshortening constrains slant. A nominal focal
  // length gives an approximate rotation, not a metric pose estimate.
  const radius = Math.max(horizontal, vertical) / 2
  const roll = Math.atan2(a.y - b.y + d.y - c.y, b.x - a.x + c.x - d.x)
  const slant = (diff: number, side: number, other: number) => {
    const limit = Math.acos(Math.min(1, side / other)) + 0.14
    return Math.max(-limit, Math.min(limit, Math.atan2(diff * w, side * other)))
  }
  const yaw = slant(length(b, c) - length(d, a), horizontal, vertical)
  const pitch = slant(length(c, d) - length(a, b), vertical, horizontal)
  const q = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'ZYX'))
  return { x, y, radius, q, time, confidence: 1 - errors * 0.05 }
}

export class TagReader {
  gray = new Uint8Array(0)
  scan(
    data: Uint8ClampedArray,
    w: number,
    h: number,
    time: number,
    mask: Uint8Array,
    queue: Int32Array,
  ) {
    if (this.gray.length < w * h) this.gray = new Uint8Array(w * h)
    const gray = this.gray
    for (let i = 0; i < w * h; i++)
      gray[i] = (data[4 * i] + 2 * data[4 * i + 1] + data[4 * i + 2]) >> 2
    // Local thresholds retain contrast in uneven lighting.
    for (let y = 0; y < h; y += 12)
      for (let x = 0; x < w; x += 12) {
        let lo = 255,
          hi = 0
        for (let j = Math.max(0, y - 8); j < Math.min(y + 20, h); j += 2)
          for (let i = Math.max(0, x - 8); i < Math.min(x + 20, w); i += 2) {
            const v = gray[j * w + i]
            lo = Math.min(lo, v)
            hi = Math.max(hi, v)
          }
        const threshold = hi - lo < 32 ? 0 : (hi + lo) / 2
        for (let j = y; j < Math.min(y + 12, h); j++)
          for (let i = x; i < Math.min(x + 12, w); i++)
            mask[j * w + i] = +(gray[j * w + i] < threshold)
      }
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue
      let count = 1,
        left = w,
        right = 0,
        top = h,
        bottom = 0
      queue[0] = i
      mask[i] = 0
      for (let j = 0; j < count; j++) {
        const u = queue[j],
          x = u % w,
          y = (u / w) | 0
        left = Math.min(x, left)
        right = Math.max(x, right)
        top = Math.min(y, top)
        bottom = Math.max(y, bottom)
        if (!x || !y || x === w - 1 || y === h - 1) continue
        for (const v of [u - 1, u + 1, u - w, u + w])
          if (mask[v]) {
            queue[count++] = v
            mask[v] = 0
          }
      }
      if (
        count < 95 ||
        right - left < 13 ||
        bottom - top < 13 ||
        bottom - top > h * 0.78 ||
        count < (right - left) * (bottom - top) * 0.18
      )
        continue
      // Extremes along both diagonals of the component form a clockwise quad.
      function extreme(x: number, y: number, ax = 0, ay = 0) {
        let max = -Infinity,
          point = { x, y }
        for (let j = 0; j < count; j++) {
          const u = queue[j] % w,
            v = (queue[j] / w) | 0
          const value = ax || ay ? u * ax + v * ay : (u - x) ** 2 + (v - y) ** 2
          if (value > max) {
            max = value
            point = { x: u, y: v }
          }
        }
        return point
      }
      const a = extreme((left + right) / 2, (top + bottom) / 2),
        c = extreme(a.x, a.y)
      const b = extreme(0, 0, c.y - a.y, a.x - c.x),
        d = extreme(0, 0, a.y - c.y, c.x - a.x)
      const corners = [a, b, c, d]
      for (let turn = 0; turn < 4; turn++) {
        const result = decode(gray, w, h, corners, time)
        if (result) return result
        corners.push(corners.shift()!)
      }
    }
  }
}
