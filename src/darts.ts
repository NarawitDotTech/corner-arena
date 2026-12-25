import { Euler } from 'three'
import { value } from './sports.ts'
import { clamp, type Body, type Control } from './motion.ts'
type Frame = { x: number; y: number; z: number; t: number }
export class Darts {
  x = 0
  y = 0
  time = 0
  flight = -1
  duration = 0.36
  arc = 0.64
  roll = 0
  pitch = 0
  yaw = 0
  wind = 0
  message = 'Move your hand to aim'
  score = 0
  tries = 0
  landed = 0
  points = 0
  target?: number[]
  ready = false
  previous?: Frame
  anchor?: Frame
  start?: Frame
  constructor(
    public flat = false,
    public difficulty = 0,
    public pace = 0,
    public squeeze = false,
  ) {
    if (squeeze) this.message = 'Open your hand to aim'
  }
  private lastPalm = -Infinity
  private openAt = -Infinity
  private lastOpen = -Infinity
  private closing = false
  private aimX = 0
  private aimY = 0
  private squeezeSample(body: Body, index: number) {
    const palm = body.palmPoint
    if (!palm || palm.hand !== index || body.time - palm.time > 165) {
      this.cancel()
      this.message = 'Show your palm'
      return
    }
    if (palm.time <= this.lastPalm) return
    if (palm.time - this.lastPalm > 210) this.cancel()
    this.lastPalm = palm.time
    if (palm.shape === 'open') {
      if (this.openAt === -Infinity) this.openAt = palm.time
      this.hold = clamp((palm.time - this.openAt) / 140, 0, 1)
      this.ready = this.hold >= 1
      this.closing = false
      this.lastOpen = palm.time
      this.aimX = this.x
      this.aimY = this.y
      if (body.grip?.tracked) {
        const e = new Euler().setFromQuaternion(body.grip.q, 'YXZ')
        this.pitch = e.x
        this.yaw = e.y
        this.roll = e.z
      }
      this.message = this.ready
        ? 'Close your hand to throw'
        : 'Open your hand to aim'
      return
    }
    if (!this.ready || palm.time - this.lastOpen > 700) {
      this.cancel()
      this.message = 'Open your hand to aim'
      return
    }
    // Lock aim at the last open frame, before closing changes wrist position.
    this.closing = true
    if (palm.shape !== 'closed') return
    const angle = [0, 0.04, 0.08][this.difficulty]
    this.target = [this.aimX - angle * this.yaw, this.aimY + angle * this.pitch]
    this.duration = [0.42, 0.36, 0.31][this.pace]
    this.arc = 4.905 * this.duration ** 2
    this.flight = this.time
    this.scored = false
    this.message = 'Throw'
    this.cancel()
  }
  backswingAt = -Infinity
  accelerationAt = -Infinity
  hold = 0
  speed = 0
  lastSpeed = 0
  samples = 0
  returning = false
  scored = false
  side = 1
  cancel() {
    this.closing = false
    this.openAt = this.lastOpen = -Infinity
    this.anchor = this.start = this.previous = undefined
    this.backswingAt = -Infinity
    this.accelerationAt = -Infinity
    this.ready = false
    this.wind = this.samples = this.speed = this.lastSpeed = this.hold = 0
  }
  // Time derivatives are evaluated once per new camera sample, never per render.
  sample(body: Body, base: Body, c: Control, index: number, reach: number) {
    if (this.target) return
    this.side = index ? 1 : -1
    if (this.squeeze) return this.squeezeSample(body, index)
    const p = body.hands[index],
      o = base.hands[index]
    const now = {
      x: p.x,
      y: p.y,
      z: this.flat ? (p.y - o.y) * 0.45 : p.z - o.z,
      t: body.time,
    }
    if (this.returning) {
      this.message = 'Return to center'
      if (Math.hypot(...c.aim) > 0.36 || Math.abs(now.z) > 0.065) return
      this.returning = false
    }
    const prev = this.previous
    const threshold = clamp(reach * 0.29, 0.054, 0.105)
    if (!prev || now.t - prev.t > 280 || now.t <= prev.t) {
      this.cancel()
      this.previous = this.anchor = now
      return
    }
    const dt = (now.t - prev.t) * 0.001
    this.previous = now
    const v = (now.z - prev.z) / dt,
      accel = (v - this.lastSpeed) / dt
    this.lastSpeed = v
    // Keep the acceleration onset briefly so slower, seated extensions can build travel.
    if (v > 0.075 && accel > 0.32) this.accelerationAt = now.t
    if (!this.start) {
      const a = this.anchor ?? now
      if (
        this.ready &&
        (!this.flat || now.t - this.backswingAt < 1200) &&
        now.z - a.z > 0.015 &&
        v > 0.092 &&
        now.t - this.accelerationAt <= 180 &&
        Math.hypot(now.x - a.x, now.y - a.y) < 0.23
      ) {
        this.start = { ...a, t: prev.t }

        this.samples = 1
        this.speed = v
        this.message = this.flat ? 'Flick up' : 'Throw forward'
      } else {
        const angles = body.grip?.tracked
          ? new Euler().setFromQuaternion(body.grip.q, 'YXZ')
          : new Euler()
        this.pitch = angles.x
        this.roll = angles.z
        this.yaw = angles.y
        // A small backswing may precede the release. Retain the settled aim
        // until the forward stroke crosses the original ready plane.
        if (
          this.ready &&
          now.z < a.z - 0.012 &&
          a.z - now.z < 0.19 &&
          Math.abs(now.x - a.x) < 0.09 &&
          Math.abs(now.y - a.y) < (this.flat ? 0.28 : 0.12)
        ) {
          if (this.backswingAt === -Infinity) this.backswingAt = now.t
          if (now.t - this.backswingAt > 1150) {
            this.cancel()
            return
          }
          this.wind = 0
          this.message = this.flat ? 'Flick up' : 'Throw forward'
          return
        }
        if (
          Math.hypot(now.x - a.x, now.y - a.y) > 0.045 ||
          Math.abs(now.z - a.z) > 0.036
        ) {
          this.backswingAt = -Infinity
          this.anchor = now
          this.hold = 0
          this.ready = false
        } else {
          this.hold = clamp((now.t - a.t) / 260, 0, 1)
          this.ready = this.hold >= 1
        }
        this.message = this.ready
          ? this.flat
            ? now.t - this.backswingAt < 1200
              ? 'Flick up'
              : 'Dip your hand'
            : 'Throw forward'
          : 'Move your hand to aim'
        return
      }
    } else {
      if (now.z - this.start.z > 0.025 && v > 0.025) this.samples++

      this.speed = Math.max(v, this.speed)
    }
    const a = this.start
    const travel = now.z - a.z
    this.wind = clamp(travel / threshold, 0, 1)
    if (
      now.t - a.t > 850 ||
      v < -0.06 ||
      Math.abs(now.x - a.x) > 0.36 ||
      Math.abs(now.y - a.y) > (this.flat ? 0.52 : 0.4)
    ) {
      this.cancel()
      this.message = 'Move your hand to aim'
      return
    }
    // Confirm forward travel on two camera frames. A reversal never releases a dart.
    if (
      travel >= threshold &&
      this.samples >= 2 &&
      this.speed > 0.115 &&
      v > 0.025
    ) {
      const gain = clamp(this.speed, 0.14, 1.45)
      this.duration = (0.47 - 0.165 * gain) * [1, 0.92, 0.82][this.pace]
      this.arc = 4.905 * this.duration ** 2
      const angle = body.grip?.tracked
        ? new Euler().setFromQuaternion(body.grip.q, 'YXZ')
        : undefined
      this.pitch = angle?.x ?? this.pitch
      this.yaw = angle?.y ?? this.yaw
      this.roll = angle?.z ?? this.roll
      const dx = clamp(now.x - a.x, -0.25, 0.25),
        dy = clamp(this.flat ? 0 : now.y - a.y, -0.25, 0.25)
      const sensitivity = [1, 1.28, 1.58][this.difficulty]
      this.target = [
        this.x +
          sensitivity * (dx * 0.77 - 0.155 * this.yaw + 0.105 * this.roll),
        this.y +
          sensitivity * (dy * 0.81 + 0.17 * this.pitch + 0.036 * (gain - 0.58)),
      ]
      this.flight = this.time
      this.scored = false
      this.returning = true
      this.message = 'Throw'
      this.cancel()
    }
  }
  update(dt: number, c: Control) {
    this.time += dt
    if (this.target) {
      const age = this.time - this.flight
      if (age >= this.duration && !this.scored) {
        this.tries++
        this.scored = true
        this.points = value(this.target[0], this.target[1])
        this.score += this.points
        if (this.points) this.landed++
        this.message =
          this.points === 50
            ? 'Bullseye!'
            : this.points
              ? '+' + this.points
              : 'Outside the board'
      }
      if (age > this.duration + 1.08) {
        this.target = undefined
        this.message = this.squeeze
          ? 'Open your hand to aim'
          : 'Return to center'
      }
    } else if (
      !this.closing &&
      !this.start &&
      (this.previous?.t ?? Infinity) - this.backswingAt > 1200
    ) {
      this.x += (c.aim[0] * 1.11 - this.x) * Math.min(1, dt * 22)
      this.y += (c.aim[1] * 1.11 - this.y) * Math.min(1, dt * 22)
    }
  }
}
