import { clamp, mix } from './motion.ts'
import type { Control, Strike } from './motion.ts'
export type Attack = {
  start: number
  strike: Strike
  resolved: boolean
  duration: number
}
export const random = (min: number, max: number) =>
  min + Math.random() * (max - min)
export class Bout {
  time = 0
  next = 1.75
  cpuScore = 0
  score = 0
  combo = 0
  best = 0
  landed = 0
  tries = 0
  blocks = 0
  dodges = 0
  x = 0
  z = 0.55
  bx = 0
  bz = -0.54
  bxTarget = 0
  nextMove = 0
  nextGuard = 3.2
  guardUntil = 0
  arms: (Attack | undefined)[] = [undefined, undefined]
  get player() {
    const [left, right] = this.arms
    return !right || (left && left.start > right.start) ? left : right
  }
  counterUntil = -1
  counterHits = 0
  lastHand = -1
  lastHit = -10
  impactKind: 'hit' | 'guard' | 'hurt' | 'miss' | 'counter' = 'miss'
  get counterReady() {
    return this.time < this.counterUntil
  }
  get comboLife() {
    return this.combo ? clamp(1 - (this.time - this.lastHit) / 2.2, 0, 1) : 0
  }
  // The camera has already observed the start of this extension. Continue
  // from that pose and let the opposite glove finish its own return.
  punch(strike: Strike) {
    const i = strike.hand,
      active = this.arms[i]
    if (active && !active.resolved) return
    this.tries++
    this.lastPunch = this.time
    this.arms[i] = {
      start: this.time - 0.09,
      strike,
      resolved: false,
      duration: 0.3,
    }
    if (
      this.difficulty > 0 &&
      !this.bot &&
      !this.counterReady &&
      Math.random() < this.difficulty * 0.086
    ) {
      this.evadeUntil = this.time + 0.32
      this.direction *= -1
    }
  }
  bot?: Attack
  flinch = -10
  hurt = -10
  evadeUntil = -1
  direction = 1
  impact = -1
  message = ''
  step = 0
  botStep = 0
  lastPunch = -5
  chain = 0
  constructor(
    public difficulty: number,
    public pace: number,
  ) {}
  get guarding() {
    return this.time < this.guardUntil && !this.bot
  }
  get distance() {
    return Math.hypot(this.x - this.bx, this.z - this.bz)
  }
  get warning() {
    return (
      this.next - this.time < [0.87, 0.65, 0.46][this.difficulty] && !this.bot
    )
  }
  get instruction() {
    if (this.time - this.impact < 0.36) return this.message
    if (this.counterReady) return 'Counter now'
    if (this.bot && !this.bot.resolved) return 'Guard up or lean aside'
    if (this.warning) return 'Guard up or lean aside'
    if (this.time - this.lastPunch < 0.32) return 'Return to guard'
    if (this.guarding) return 'Try a short hook'
    if (this.distance > 1.08) return 'Lean in or let your rival approach'
    return [
      'Punch straight ahead',
      'Try a short hook',
      'Mix left and right',
      'Punch, then pull back',
    ][this.tries % 4]
  }
  feedback(text: string, kind: Bout['impactKind'] = 'miss') {
    this.impactKind = kind
    this.message = text
    this.impact = this.time
  }
  update(dt: number, c: Control) {
    const t = (this.time += dt)
    const speed = [0.9, 1, 1.15][this.pace]
    if (!this.comboLife) this.combo = 0
    const old = this.x,
      last = this.bx,
      oz = this.bz
    this.x = clamp(this.x + c.lean * dt * 0.78, -1.15, 1.15)
    this.z = mix(this.z, 0.51 - c.step * 0.21, Math.min(1, dt * 5))
    if (t >= this.nextMove && !this.warning) {
      this.bxTarget = clamp(
        this.x + random(-0.28, 0.28) * (1 + 0.28 * this.difficulty),
        -1.3,
        1.3,
      )
      this.nextMove = t + random(0.65, 1.35)
    }
    if (this.next - t > 1.18 && t > this.nextGuard && !this.counterReady) {
      this.guardUntil = t + random(0.32, 0.58)
      this.nextGuard = t + random(2.4, 4.1)
    }
    if (this.warning) this.bxTarget = this.x
    this.bx += clamp(this.bxTarget - this.bx, -dt * 0.55, dt * 0.55)
    const desired =
      this.z -
      (this.warning || this.bot?.resolved === false
        ? 0.88
        : t - this.flinch < 0.18
          ? 1.04
          : 0.955 + 0.055 * Math.sin(t * 2.35))
    this.bz += clamp(desired - this.bz, -dt * 0.65, dt * 0.68)
    this.step = mix(
      this.step,
      Math.min(1, (Math.abs(this.x - old) / dt) * 1.4),
      0.23,
    )
    this.botStep = mix(
      this.botStep,
      Math.min(1, (Math.hypot(this.bx - last, this.bz - oz) / dt) * 2),
      0.23,
    )
    if (c.strike) this.punch(c.strike)
    if (t >= this.next && !this.bot && t - this.flinch > 0.22) {
      const hand = this.chain++ % 2
      this.bot = {
        start: t,
        resolved: false,
        duration: [0.75, 0.6, 0.47][this.difficulty] / speed,
        strike: {
          hand,
          forward: 1,
          dx: 0,
          dy: 0,
          type: Math.random() < 0.23 ? 'Hook' : hand ? 'Cross' : 'Jab',
        },
      }
      const followUp = this.difficulty > 0 && this.chain % 3 === 2
      this.next =
        t +
        (followUp ? 1.24 : random(2.05, 2.85) - 0.24 * this.difficulty) / speed
    }
    for (const a of this.arms) {
      if (!a) continue
      const f = (t - a.start) / a.duration
      if (!a.resolved && f >= 0.44) {
        a.resolved = true
        if (this.distance > 1.125 || t < this.evadeUntil) {
          this.feedback('Out of reach')
          this.combo = 0
        } else if (this.guarding && a.strike.type !== 'Hook') {
          this.feedback('Blocked')
          this.combo = 0
        } else {
          this.combo++
          this.landed++
          this.best = Math.max(this.combo, this.best)
          const counter = this.counterReady
          const alternating = this.combo > 1 && this.lastHand !== a.strike.hand
          const pts =
            10 +
            Math.min(5, this.combo - 1) * 2 +
            (counter ? 8 : 0) +
            (alternating ? 3 : 0)
          if (counter) this.counterHits++
          this.counterUntil = -1
          this.lastHand = a.strike.hand
          this.lastHit = t
          this.score += pts
          this.flinch = t
          this.feedback(
            (counter ? 'Counter' : a.strike.type) + '  +' + pts,
            counter ? 'counter' : 'hit',
          )
          if (
            this.bot &&
            !this.bot.resolved &&
            (t - this.bot.start) / this.bot.duration < 0.26
          )
            this.bot = undefined
        }
      }
      if (f > 1) this.arms[a.strike.hand] = undefined
    }
    if (this.bot) {
      const a = this.bot,
        f = (t - a.start) / a.duration
      if (!a.resolved && f >= 0.44) {
        a.resolved = true
        if (this.distance > 1.12 || Math.abs(c.lean) > 0.43 || c.duck > 0.45) {
          this.dodges++
          this.score += 6
          this.counterUntil = t + 1.15
          this.feedback('Evaded  +6', 'guard')
        } else if (
          c.cover
            ? c.cover.some(
                (level, i) =>
                  level > 0.61 && (!this.arms[i] || this.arms[i]?.resolved),
              )
            : c.guard > 0.61 && !this.player
        ) {
          this.blocks++
          this.score += 4
          this.counterUntil = t + 1.15
          this.feedback('Guard  +4', 'guard')
        } else {
          this.hurt = t
          this.cpuScore += 10
          this.combo = 0
          this.counterUntil = -1
          this.feedback('Rival scores', 'hurt')
        }
      }
      if (f > 1) this.bot = undefined
    }
  }
}
