import { Vector3 as V, Quaternion } from 'three'
import { clamp, type Control } from './motion.ts'
const floor = 0.786
const net = 0.937

// Measured from the bundled GLB. Both the mesh and contact volume pivot
// around the rubber face. Effective radii include ball radius and assistance.
export const blade = { scale: 0.233, centerY: 0.31, centerZ: -0.027 }
const radii = [0.224, 0.176, 0.157]
const slabs = [0.084, 0.061, 0.055]

// Intersect a relative-motion segment with the finite elliptic blade.
// Clip by depth first, then find the earliest point inside the face.
export function bladeContact(a: V, b: V, level: number) {
  const depth = slabs[level]
  const dz = b.z - a.z
  let lo = 0,
    hi = 1
  if (Math.abs(dz) < 1e-9) {
    if (Math.abs(a.z) > depth) return
  } else {
    const near = (-depth - a.z) / dz,
      far = (depth - a.z) / dz
    lo = Math.max(0, Math.min(near, far))
    hi = Math.min(1, Math.max(near, far))
    if (lo > hi) return
  }
  const dx = b.x - a.x,
    dy = (b.y - a.y) * 0.94
  const x = a.x + lo * dx,
    y = a.y * 0.94 + lo * dy
  const c = x * x + y * y - radii[level] ** 2
  if (c <= 0) return lo
  const dot = x * dx + y * dy,
    length2 = dx * dx + dy * dy
  const discriminant = dot * dot - length2 * c
  if (dot >= 0 || discriminant < 0) return
  const hit = lo + c / (-dot + Math.sqrt(discriminant))
  if (hit <= hi) return hit
}

export function shot(velocity: V, q: Quaternion, incoming: V, height = 0) {
  const normal = new V(0, 0, 1).applyQuaternion(q)
  // The ball transmits only part of its tangential speed through the rubber.
  // Keep a resting vertical block close to flat, with spin mainly from a brush.
  const relative = velocity.clone().addScaledVector(incoming, -0.2)
  const tangential = relative
    .clone()
    .addScaledVector(normal, -relative.dot(normal))
  const swing = clamp(-velocity.dot(normal), -0.6, 3)
  // A descending drive must meet a high ball with a slightly closed blade.
  // Inputs are measured in virtual metres per second after reach calibration.
  const smash =
    height >= 1.035 &&
    velocity.z < -1.15 &&
    velocity.y < -0.32 &&
    swing > 1.3 &&
    normal.y > 0.075 &&
    normal.y < 0.55 &&
    normal.z > 0.76
  const speed = smash
    ? clamp(6.7 + 1.18 * swing - 0.36 * velocity.y, 8.6, 10.8)
    : clamp(
        2.65 +
          incoming.z * 0.36 +
          swing * 1.28 +
          Math.min(1.1, 0.32 * velocity.length()),
        3.5,
        8.7,
      )
  const spin = clamp(0.65 * tangential.y + 0.22 * velocity.y + 0.52 * normal.y)
  const curve = clamp(0.58 * tangential.x + 0.22 * velocity.x + 0.48 * normal.x)
  return { normal, speed, spin, curve, smash }
}
export class Rally {
  time = 0
  score = 0
  cpuScore = 0
  tries = 0
  landed = 0
  contacts = 0
  ball = new V(0, 1.04, -1.4)
  velocity = new V()
  bat = new V(0, 1.02, 1.27)
  rotation = new Quaternion()
  batSpeed = new V()
  bot = new V(-0.14, 1.04, -1.4)
  botRoot = 0.16
  botMotion = 0
  botSwing = 0
  botReach = false
  botGoal = new V()
  impact = -10
  botImpact = -10
  botSpin = 0
  spin = 0
  curve = 0
  bounce = 0
  outbound = false
  serving = false
  state: 'serve' | 'flight' | 'point' | 'over' = 'serve'
  countdown = 0.85
  message = 'Rival serves'
  constructor(
    public level: number,
    public speed: number,
    public goal = 5,
  ) {}
  get playerServe() {
    const n = this.score + this.cpuScore
    return this.goal === 11 && n >= 20
      ? n % 2 === 1
      : Math.floor(n / 2) % 2 === 1
  }
  get batX() {
    return this.bat.x
  }
  get batY() {
    return this.bat.y
  }
  get botX() {
    return this.bot.x
  }
  get over() {
    return this.state === 'over'
  }
  point(player: boolean) {
    if (this.state !== 'flight') return
    if (player) this.score++
    else this.cpuScore++
    this.state =
      this.goal > 0 &&
      Math.max(this.score, this.cpuScore) >= this.goal &&
      (this.goal !== 11 || Math.abs(this.score - this.cpuScore) >= 2)
        ? 'over'
        : 'point'
    this.message = player ? 'Your point' : 'Rival point'
    this.velocity.set(0, 0, 0)
    this.countdown = 1.15
  }
  serve() {
    this.state = 'flight'
    this.serving = true
    this.outbound = this.playerServe
    this.bounce = -1
    this.botSpin = this.spin = this.curve = 0
    this.ball.copy(this.outbound ? this.bat : this.bot)
    this.ball.x = clamp(this.ball.x, -0.55, 0.55)
    this.ball.y = 1.055
    this.ball.z = this.outbound ? 1.4 : -1.4
    const goal = this.outbound
      ? -0.16
      : this.level === 0
        ? 0.31
        : (Math.random() - 0.5) * 1.06
    this.velocity.set(
      (goal - this.ball.x) / 0.75,
      -1.72,
      this.outbound ? -3.74 : 3.74,
    )
    if (this.outbound) {
      this.impact = this.time
      this.predict()
    } else {
      this.tries++
      this.botImpact = this.time
    }
    this.message = 'Follow the ball'
  }
  advance(p: V, v: V, h: number) {
    const ay = -9.81 - 2.15 * this.spin
    p.x += v.x * h + 1.12 * this.curve * h * h
    p.y += v.y * h + (ay * h * h) / 2
    p.z += v.z * h
    v.x += 2.24 * this.curve * h
    v.y += ay * h
  }
  rebound(p: V, v: V) {
    p.y = floor + (floor - p.y) * 0.86
    v.y *= -0.86 + 0.075 * this.spin
    v.z *= 0.974 + 0.105 * this.spin
    v.x += 0.46 * this.curve
  }
  predict() {
    const p = this.ball.clone(),
      v = this.velocity.clone()
    for (let j = 0; j < 220 && p.z > -1.4; j++) {
      this.advance(p, v, 0.005)
      if (
        p.y < floor &&
        v.y < 0 &&
        Math.abs(p.x) <= 0.763 &&
        Math.abs(p.z) <= 1.37
      )
        this.rebound(p, v)
    }
    // Easy anticipates shorter angles and underestimates the lateral kick.
    // A well-aimed wide return can beat it even in slow motion.
    const expectedX =
      p.x * [0.58, 0.9, 1][this.level] +
      this.curve * [0.085, 0.04, 0.01][this.level]
    this.botGoal.set(clamp(expectedX, -0.8, 0.8), clamp(p.y, 0.87, 1.38), -1.4)
  }
  playerHit() {
    const result = shot(
      this.batSpeed,
      this.rotation,
      this.velocity,
      this.ball.y,
    )
    this.spin = result.spin
    this.curve = result.curve
    this.landed++
    this.contacts++
    this.bounce = 0
    this.impact = this.time
    this.outbound = true
    this.serving = false
    const { speed, normal, smash } = result
    // A firmer drive goes deeper. Launch once, then gravity and spin alone
    // govern the flight. Strongly closed or open faces can hit the net or go long.
    const t = (this.ball.z + 0.72 + clamp((speed - 4) * 0.094, 0, 0.36)) / speed
    this.velocity.set(
      -this.bat.x * 1.05 + this.batSpeed.x * 0.28 - normal.x * speed * 0.45,
      // A smash starts downwards. A face closed too far will catch the net.
      smash
        ? -0.045 -
            normal.y * 0.72 +
            this.batSpeed.y * 0.102 -
            clamp((this.ball.y - 1.12) * 2.5, 0, 0.65)
        : (floor - this.ball.y) / t +
            (9.81 + 2.15 * this.spin) * t * 0.5 -
            normal.y * 0.95 +
            this.batSpeed.y * 0.14,
      -speed,
    )
    this.predict()
    this.message = smash
      ? 'Smash'
      : Math.abs(this.spin) > 0.36
        ? this.spin > 0
          ? 'Topspin'
          : 'Backspin'
        : Math.abs(this.curve) > 0.36
          ? 'Sidespin'
          : 'Return'
  }
  cpuHit() {
    this.botImpact = this.time
    this.botSwing = 1
    this.tries++
    this.bounce = 0
    this.outbound = this.serving = false
    const k = this.level
    const target =
      k === 0
        ? this.tries % 2
          ? 0.31
          : -0.31
        : (k === 2 && Math.random() < 0.62
            ? -Math.sign(this.bat.x || 1)
            : Math.random() > 0.5
              ? 1
              : -1) *
          (0.12 + Math.random() * (0.22 + 0.12 * k))
    this.spin = this.botSpin = k ? (Math.random() - 0.38) * 0.75 * k : 0
    this.curve = (Math.random() - 0.5) * 0.48 * k
    const speed = 4.05 + k * 0.55 + Math.random() * 0.34 * k
    const t = (0.64 - this.ball.z) / speed
    this.velocity.set(
      ((target - this.ball.x) * speed) / 2.65 - this.curve * 0.7,
      (floor - this.ball.y) / t + ((9.81 + 2.15 * this.spin) * t) / 2,
      speed,
    )
    this.message = 'Follow the ball'
  }
  // Visual prediction only. Never steer the ball or move the paddle.
  guide() {
    if (
      this.level ||
      this.state !== 'flight' ||
      this.outbound ||
      this.velocity.z <= 0 ||
      this.ball.z >= this.bat.z
    )
      return
    const p = this.ball.clone(),
      v = this.velocity.clone()
    let bounce = this.bounce
    // Easy has no incoming spin. Solve each upcoming bounce analytically.
    while (bounce < 1) {
      const t =
        (v.y + Math.sqrt(Math.max(0, v.y ** 2 + 19.62 * (p.y - floor)))) / 9.81
      this.advance(p, v, t)
      if (p.z >= this.bat.z || Math.abs(p.x) > 0.763 || Math.abs(p.z) > 1.37)
        return
      this.rebound(p, v)
      bounce++
    }
    this.advance(p, v, (this.bat.z - p.z) / v.z)
    if (p.y < floor) return
    return { position: p, aligned: p.distanceTo(this.bat) < 0.154 }
  }
  step(h: number, from = this.bat, orientation = this.rotation) {
    const p = this.ball,
      v = this.velocity,
      prev = p.z
    const start = !this.outbound && this.bounce === 1 ? p.clone() : undefined
    this.advance(p, v, h)
    if (prev * p.z <= 0) {
      // Evaluate at the net, not the end of a fast descending substep.
      const past = v.z ? p.z / v.z : 0
      const crossingY =
        p.y - v.y * past - ((9.81 + 2.15 * this.spin) * past ** 2) / 2
      if (crossingY < net || this.bounce < 0) {
        this.point(!this.outbound)
        return
      }
    }
    const inBounds = Math.abs(p.x) <= 0.763 && Math.abs(p.z) <= 1.37
    if (p.y <= floor && v.y < 0) {
      if (!inBounds || this.bounce === 1) {
        this.point(this.bounce === 1 ? this.outbound : !this.outbound)
        return
      }
      const receiverSide = p.z < 0 === this.outbound
      if (receiverSide !== (this.bounce === 0)) {
        this.point(!this.outbound)
        return
      }
      this.bounce++
      this.rebound(p, v)
    }
    // A receiver cannot strike a ball after it has already passed the court.
    const limit = this.bounce === 1 ? (this.outbound ? 1.58 : 1.57) : 1.37
    if ((this.outbound ? -p.z : p.z) > limit || Math.abs(p.x) > 1.04) {
      this.point(this.bounce === 1 ? this.outbound : !this.outbound)
      return
    }
    if (this.bounce === 1) {
      if (!this.outbound) {
        const local = p
          .clone()
          .sub(this.bat)
          .applyQuaternion(this.rotation.clone().invert())
        const previous = start
          ? start
              .clone()
              .sub(from)
              .applyQuaternion(orientation.clone().invert())
          : local
        const hit = bladeContact(previous, local, this.level)
        if (hit !== undefined) {
          if (start) {
            p.lerpVectors(start, p, hit)
            v.y += (9.81 + 2.15 * this.spin) * h * (1 - hit)
            v.x -= 2.24 * this.curve * h * (1 - hit)
            this.rotation.slerpQuaternions(
              orientation,
              this.rotation.clone(),
              hit,
            )
            this.bat.lerpVectors(from, this.bat.clone(), hit)
          }
          this.playerHit()
          return
        }
        if (p.z > 0.27)
          this.message =
            p.x > this.bat.x + 0.11
              ? 'Slide right'
              : p.x < this.bat.x - 0.11
                ? 'Slide left'
                : 'Follow the ball'
      } else if (
        Math.abs(p.z - this.bot.z) < 0.032 &&
        p.distanceTo(this.bot) < 0.15
      ) {
        this.cpuHit()
        return
      }
    }
  }
  moveBot(dt: number) {
    const active =
      this.outbound &&
      this.state === 'flight' &&
      this.time - this.impact > [0.21, 0.14, 0.085][this.level]
    const goal = active ? this.botGoal : new V(-0.14, 1.055, -1.4)
    const until = active
      ? (this.ball.z + 1.4) / Math.max(0.1, -this.velocity.z)
      : this.state === 'serve' && !this.playerServe
        ? this.countdown
        : 5
    const follow = Math.max(0, 1 - (this.time - this.botImpact) / 0.38)
    this.botSwing = follow || clamp(1 - until / 0.52, 0, 1)
    const x = goal.x + 0.27
    const dx = clamp(
      x - this.botRoot,
      -dt * (0.76 + 0.45 * this.level),
      dt * (0.76 + 0.45 * this.level),
    )
    this.botRoot += dx
    this.botMotion +=
      (Math.abs(dx) / Math.max(dt, 0.001) - this.botMotion) *
      Math.min(1, dt * 11)
    const reach = clamp(goal.x, this.botRoot - 0.54, this.botRoot + 0.03)
    const offset = Math.sin(this.botSwing * Math.PI)
    const target = new V(
      reach + (follow ? 0.12 : -0.05) * offset,
      goal.y + (follow ? 0.16 : -0.07) * offset,
      -1.4 + (follow ? 0.13 : -0.14) * offset,
    )
    this.bot.add(
      target.sub(this.bot).clampLength(0, dt * (1.41 + this.level * 0.82)),
    )
    this.botReach = active && this.bot.distanceTo(goal) < 0.15
  }
  // A gap is not a stroke. Reposition without sweeping the unseen path.
  reanchor(c: Control) {
    this.bat.set(
      0.81 * c.aim[0],
      clamp(1.02 + c.aim[1] * 0.39, 0.837, 1.46),
      1.27 - 0.228 * (c.grip?.depth ?? 0),
    )
    this.batSpeed.set(0, 0, 0)
    this.rotation.copy(c.grip?.q ?? new Quaternion())
  }
  update(dt: number, c: Control) {
    if (this.over || dt <= 0) return
    this.time += dt
    const startBat = this.bat.clone(),
      startRotation = this.rotation.clone()
    const target = new V(
      0.81 * c.aim[0],
      clamp(1.02 + c.aim[1] * 0.39, 0.837, 1.46),
      1.27 - 0.228 * (c.grip?.depth ?? 0),
    )
    const offset = target
      .sub(this.bat)
      .multiplyScalar(Math.min(1, dt * 50))
      .clampLength(0, dt * 6.2)
    this.bat.add(offset)
    this.batSpeed.lerp(offset.multiplyScalar(1 / dt), 1 - Math.exp(-18 * dt))
    this.rotation.copy(c.grip?.q ?? new Quaternion())
    this.moveBot(dt)
    if (this.state !== 'flight') {
      this.countdown -= dt
      if (this.state === 'point') {
        if (this.countdown <= 0) {
          this.state = 'serve'
          this.countdown = 0.94
          this.message = this.playerServe ? 'You serve' : 'Rival serves'
        }
      } else {
        this.ball.copy(this.playerServe ? this.bat : this.bot)
        this.ball.x = clamp(this.ball.x, -0.55, 0.55)
        this.ball.z = this.playerServe ? 1.4 : -1.4
        this.ball.y = 1.055 + 0.16 * Math.sin((1 - this.countdown) * Math.PI)
        if (this.countdown <= 0) this.serve()
      }
      return
    }
    // Advance both objects through the same wall-clock interval. Ball
    // slow motion must never slow the player's actual hand motion.
    const interval =
      dt * [0.52, 0.77, 1][this.speed] * [0.82, 1, 1.12][this.level]
    const finishBat = this.bat.clone(),
      finishRotation = this.rotation.clone()
    const steps = Math.ceil(
      Math.max(interval / 0.004, startRotation.angleTo(finishRotation) / 0.05),
    )
    const from = new V(),
      orientation = new Quaternion()
    this.bat.copy(startBat)
    this.rotation.copy(startRotation)
    for (let i = 1; i <= steps && this.state === 'flight'; i++) {
      from.copy(this.bat)
      orientation.copy(this.rotation)
      this.bat.lerpVectors(startBat, finishBat, i / steps)
      this.rotation.slerpQuaternions(startRotation, finishRotation, i / steps)
      this.step(interval / steps, from, orientation)
    }
    this.bat.copy(finishBat)
    this.rotation.copy(finishRotation)
  }
}
