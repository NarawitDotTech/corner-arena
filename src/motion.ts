import type { Palm } from './hand.ts'
import type { Grip } from './grip.ts'
export type Point = { x: number; y: number; z: number; visibility?: number }
export type Sample = { time: number; people: Point[][]; world: Point[][] }
export type Hand = {
  x: number
  y: number
  z: number
  bend: number
  poseDepth?: number
  score: number
}
export type Body = {
  palmPoint?: Palm
  grip?: Grip
  center?: number[]
  hands: Hand[]
  x: number
  y: number
  width: number
  time: number
}
export const clamp = (n: number, l = -1, h = 1) => Math.min(h, Math.max(l, n))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
const length = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export function measure({ time, people, world }: Sample): Body | null {
  if (people.length !== 1 || people[0].length < 23 || !world[0]) return null
  const l = people[0],
    w = world[0],
    a = l[11],
    b = l[12]
  const width = Math.abs(((a.x - b.x) * 4) / 3),
    x = 1 - (a.x + b.x) / 2,
    y = (a.y + b.y) / 2
  if (
    Math.min(a.visibility ?? 0, b.visibility ?? 0) < 0.6 ||
    width < 0.095 ||
    width > 0.85 ||
    Math.abs(x - 0.5) > 0.36
  )
    return null
  const hands = [0, 1].map((i) => {
    const shoulder = w[11 + i],
      elbow = w[13 + i],
      wrist = w[15 + i],
      p = l[15 + i]
    const reach =
      length(shoulder, wrist) /
      (length(shoulder, elbow) + length(elbow, wrist) + 0.0001)
    return {
      x: ((1 - p.x - x) * 4) / 3 / width,
      y: (y - p.y) / width,
      z: shoulder.z - wrist.z,
      bend: reach,
      poseDepth: ((l[11 + i].z - p.z) * 4) / 3 / width,
      score: Math.min(
        l[13 + i].visibility ?? 0,
        p.visibility ?? 0,
        p.x < 0.008 || p.x > 0.992 || p.y < 0.01 || p.y > 0.99 ? 0 : 1,
      ),
    }
  })
  return { time, x, y, width, hands }
}
export type Strike = {
  hand: number
  dx: number
  dy: number
  forward: number
  type: 'Jab' | 'Cross' | 'Hook' | 'Uppercut'
}
export type Control = {
  grip?: Grip
  extension?: number[]
  cover?: number[]
  guard: number
  lean: number
  step: number
  duck: number
  lowered: boolean
  strike?: Strike
  aim: number[]
}
export function neutral(): Control {
  return { guard: 0, lean: 0, step: 0, duck: 0, lowered: false, aim: [0, 0] }
}
export class Motion {
  base?: Body
  stage: 'guard' | 'reach' | 'return' | 'ready' = 'guard'
  count = 0
  start = 0
  max = 0.0
  limit = 0.19
  private armed = [false, false]
  private onset = [-1, -1]
  private raised = [false, false]
  private lastSeen = [-Infinity, -Infinity]
  constructor(
    public hand = -1,
    public sensitivity = 0,
    public seated = false,
    public physical = false,
  ) {}
  get indices() {
    return this.hand < 0 ? [0, 1] : [this.hand]
  }
  valid(body: Body | null): body is Body {
    if (!body) return false
    const visible = (i: number) => body.hands[i].score > 0.48
    return this.stage === 'ready'
      ? this.indices.some(visible)
      : this.indices.every(visible)
  }
  useDefaultReach(time: number) {
    if (!this.base) return
    this.max = this.seated ? 0.17 : 0.23
    this.limit = this.max * [0.48, 0.65, 0.82][this.sensitivity]
    this.stage = 'ready'
    for (const i of this.indices) {
      this.armed[i] = true
      this.lastSeen[i] = time
    }
  }
  resetStroke() {
    for (const i of [0, 1]) this.resetArm(i)
  }
  private resetArm(i: number) {
    this.armed[i] = this.raised[i] = false
    this.onset[i] = -1
    this.lastSeen[i] = -Infinity
  }
  sample(b: Body): Control {
    const c = neutral(),
      t = b.time,
      indices = this.indices.filter((i) => b.hands[i].score > 0.48)
    for (const i of this.indices) if (!indices.includes(i)) this.resetArm(i)
    if (!indices.length) return c
    const lower = indices.every(
      (i) => b.hands[i].y < (this.seated ? -0.78 : -0.65),
    )
    c.lowered = lower
    if (this.stage === 'guard' || !this.base) {
      if (
        lower ||
        indices.some(
          (i) =>
            b.hands[i].y < (this.seated ? -0.66 : -0.5) ||
            b.hands[i].y > (this.physical ? 1.2 : 0.85),
        )
      ) {
        this.start = 0
        this.base = undefined
        return c
      }
      if (
        !this.start ||
        !this.base ||
        indices.some(
          (i) =>
            Math.hypot(
              b.hands[i].x - this.base!.hands[i].x,
              b.hands[i].y - this.base!.hands[i].y,
            ) > 0.095,
        )
      ) {
        this.base = {
          ...b,
          center: b.center?.slice(),
          hands: b.hands.map((h) => ({ ...h })),
        }
        this.count = 1
        this.start = t
      } else {
        const f = 1 / ++this.count
        if (!this.base.center && b.center) this.base.center = b.center.slice()
        if (this.base.center && b.center)
          for (const i of [0, 1])
            this.base.center[i] = mix(this.base.center[i], b.center[i], f)
        for (const k of ['x', 'y', 'width'] as const)
          this.base[k] = mix(this.base[k], b[k], f)
        for (const i of indices)
          for (const k of ['x', 'y', 'z', 'bend'] as const)
            this.base.hands[i][k] = mix(this.base.hands[i][k], b.hands[i][k], f)
        if (t - this.start > 1000 && this.count >= 5) this.stage = 'reach'
      }
      return c
    }
    const base = this.base
    c.lean = clamp((((b.x - base.x) * 4) / 3 / base.width) * 3.7)
    c.step = clamp((b.width / base.width - 1) * 4)
    c.duck = clamp(((b.y - base.y) / base.width) * 3.3, 0, 1)
    const moves = indices.map((i) => {
      const h = b.hands[i],
        g = base.hands[i],
        dx = h.x - g.x,
        dy = h.y - g.y
      const forward = clamp((h.z - g.z) * 1.3 + (h.bend - g.bend) * 0.47, 0, 1)
      const inward = dx * (i === 0 ? 1 : -1)
      const reach = Math.max(
        forward,
        Math.max(0, inward) * 0.87,
        Math.max(dy, 0) * 0.72,
      )
      return { hand: i, dx, dy, forward, inward, reach }
    })
    const best = moves.reduce((a, b) => (a.reach > b.reach ? a : b))
    if (this.stage === 'reach') {
      if (best.reach > (this.seated ? 0.084 : 0.115)) {
        this.max = best.reach
        this.stage = 'return'
      }
      return c
    }
    if (this.stage === 'return') {
      this.max = Math.max(this.max, best.reach)
      if (best.reach < (this.seated ? 0.055 : 0.085) && !lower) {
        this.limit = clamp(
          this.max * [0.48, 0.65, 0.82][this.sensitivity],
          this.seated ? 0.07 : 0.095,
          0.37,
        )
        this.stage = 'ready'
        for (const i of indices) {
          this.armed[i] = true
          this.lastSeen[i] = t
        }
      }
      return c
    }
    c.aim = [clamp(best.dx * 2), clamp(best.dy * 2)]
    if (lower) {
      this.resetStroke()
      return c
    }
    // Keep each arm independent. Vertical movement protects the head.
    // A punch also needs extension or a cross-body sweep.
    const limit = Math.min(this.limit, [0.135, 0.19, 0.255][this.sensitivity])
    c.cover = [0, 0]
    c.extension = [0, 0]
    let strongest = 0
    for (const m of moves) {
      const i = m.hand,
        h = b.hands[i],
        g = base.hands[i]
      if (t - this.lastSeen[i] > 260) this.resetArm(i)
      this.lastSeen[i] = t
      const elbowGain = h.bend - g.bend
      const depthGain = h.z - g.z
      // A camera under the display can underestimate world-space extension.
      // Use relative image depth only when the elbow or metric depth agrees.
      const depthCue = (h.poseDepth ?? 0) - (g.poseDepth ?? 0)
      const supported = depthGain > 0.025 || elbowGain > 0.05
      const straight = Math.max(
        m.forward,
        1.18 * depthGain,
        0.68 * elbowGain,
        supported ? clamp(depthCue * 0.34, 0, 0.23) : 0,
      )
      const lift = this.seated ? 0.092 : 0.125
      const high = m.dy > (this.raised[i] ? lift * 0.53 : lift)
      const guarding =
        high && straight < Math.max(limit * 1.15, 0.15) && m.inward < 0.47
      this.raised[i] = guarding
      c.cover[i] = guarding ? 1 : clamp(0.3 + m.dy * 1.15, 0, 0.55)
      const hook = Math.max(0, m.inward - 0.075) * 0.82
      const drive = guarding ? 0 : Math.max(straight, hook)
      // Continuous glove motion is visual only. Scoring still needs a
      // deliberate threshold crossing followed by a fresh retraction.
      c.extension[i] = clamp((drive / limit - 0.12) * 0.59, 0, 0.73)
      if (drive < limit * 0.55 && m.dy > -0.42) {
        this.armed[i] = true
        this.onset[i] = -1
      }
      if (!this.armed[i] || guarding || m.dy < -0.42) continue
      if (drive >= limit * 0.55 && this.onset[i] < 0) this.onset[i] = t
      if (this.onset[i] < 0 || t - this.onset[i] > 750) continue
      const confirmed = h.score > 0.73 && depthGain > 0.03 && elbowGain > 0.045
      if (
        drive >= limit &&
        (confirmed || t - this.onset[i] >= 18 || drive > limit * 1.45)
      ) {
        this.armed[i] = false
        this.onset[i] = -1
        if (drive > strongest) {
          strongest = drive
          c.strike = {
            ...m,
            forward: straight,
            type:
              hook > straight
                ? 'Hook'
                : m.dy > 0.24 && m.dy > straight * 1.35
                  ? 'Uppercut'
                  : i
                    ? 'Cross'
                    : 'Jab',
          }
        }
      }
    }
    c.guard = Math.max(...c.cover)

    return c
  }
}
export class Pointer {
  target = ''
  since = 0
  blocked = ''
  x = 0.5
  y = 0.5
  index = -1
  last = 0
  reset() {
    this.target = ''
    this.index = -1
    this.candidate = 0
    this.last = 0
    this.blocked = ''
  }
  seen = -Infinity
  candidate = 0
  hold(t: number) {
    this.target = ''
    if (t - this.seen > 170) this.reset()
  }
  move(body: Body, seated = false) {
    const t = body.time
    const old = this.index >= 0 ? body.hands[this.index] : null
    if (old && old.score <= 0.5 && t - this.seen <= 170) return false
    const eligible = body.hands
      .map((h, i) => ({ h, i }))
      .filter((a) => a.h.score > 0.5 && a.h.y > (seated ? -0.74 : -0.58))
      .sort((a, b) => b.h.y - a.h.y)
    let active = eligible[0]
    if (!active) return false
    if (eligible.length === 2) {
      const gap = active.h.y - eligible[1].h.y
      if (gap < (active.i === this.index ? 0.095 : 0.16)) {
        this.candidate = 0
        return false
      }
      if (old && active.i !== this.index) {
        if (gap < 0.25) {
          this.candidate = 0
          return false
        }
        if (!this.candidate) this.candidate = t
        if (t - this.candidate < 95) return false
      }
    }
    if (this.index !== active.i) this.target = ''
    this.candidate = 0
    this.index = active.i
    this.seen = t
    this.x = clamp(0.5 + active.h.x * (seated ? 0.91 : 0.64), 0.006, 0.994)
    this.y = clamp(
      (seated ? 0.41 : 0.53) - active.h.y * (seated ? 1.15 : 0.91),
      0.006,
      0.994,
    )
    return true
  }
  dwell(id: string, t: number) {
    if (this.last && t - this.last > 420) this.target = ''
    this.last = t
    if (id !== this.blocked) this.blocked = ''
    if (this.target !== id) {
      this.target = id
      this.since = t
    }
    const progress = id && this.blocked !== id ? (t - this.since) / 1050 : 0
    if (progress >= 1) this.blocked = id
    return progress
  }
}
