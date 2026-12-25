import {
  clamp,
  mix,
  measure,
  type Body,
  type Hand,
  type Point,
  type Sample,
} from './motion.ts'

// Coordinates are measured in shoulder widths (depth in metres). At rest
// suppress sub-threshold changes. At speed use the current sample almost directly.
export function follow(prev: number, next: number, dt: number, band: number) {
  const d = next - prev
  if (Math.abs(d) <= band) return prev
  const travel = (Math.abs(d) - band) / band
  const cutoff = 0.78 + Math.min(45, 0.092 * travel * travel)
  const alpha = 1 - Math.exp(-2 * Math.PI * cutoff * dt)
  return mix(prev, next - Math.sign(d) * band * (1 - alpha), alpha)
}
const gap = (a: Hand, b: Hand) => Math.hypot(a.x - b.x, a.y - b.y)
const valid = (h: Hand) =>
  h.score > 0.5 && [h.x, h.y, h.z, h.bend].every(Number.isFinite)

export class Stabilizer {
  boxing = false
  last = -1
  stable?: Body
  points?: Point[]
  pending: (Hand | undefined)[] = []
  badSince = [0, 0]
  held = false
  previous?: Body
  reset() {
    this.stable = undefined
    this.points = undefined
    this.previous = undefined
    this.last = -1
    this.pending = []
    this.badSince = [0, 0]
    this.held = false
  }
  process(sample: Sample, raw = measure(sample)) {
    const t = sample.time
    if (
      !raw ||
      t <= this.last ||
      ![raw.x, raw.y, raw.width, t].every(Number.isFinite)
    )
      return null
    const old = this.stable,
      dt = clamp((t - this.last) / 1000, 0.012, 0.13)
    const restart = !old || t - this.last > 240
    if (restart) this.pending = []
    const l = sample.people[0]
    if (!restart) {
      // An implausible single-frame change in torso scale is usually a new person or occlusion.
      if (
        Math.abs(raw.width - old.width) > old.width * 0.38 ||
        Math.hypot(raw.x - old.x, raw.y - old.y) > old.width * 0.65
      )
        return null
    }
    const next: Body = { ...raw, hands: raw.hands.map((h) => ({ ...h })) }
    const points = l.map((p) => ({ ...p }))
    if (!restart) {
      next.x = follow(old.x, raw.x, dt, old.width * 0.007)
      next.y = follow(old.y, raw.y, dt, old.width * 0.009)
      next.width = follow(old.width, raw.width, dt, old.width * 0.013)
    }
    this.held = false
    for (const i of [0, 1]) {
      const h = raw.hands[i],
        prev = old?.hands[i],
        nextHand = next.hands[i]
      const p = this.pending[i]
      // A fast sweep should not become a series of outliers. Only relax
      // the distance gate for motion consistent with two fresh observations.
      const prior = this.previous?.hands[i]
      let continuing = false
      if (
        !restart &&
        prev &&
        prior &&
        valid(prev) &&
        valid(prior) &&
        h.score >= 0.68
      ) {
        const ratio = clamp(
          (t - old.time) / (old.time - this.previous!.time),
          0.35,
          2.5,
        )
        const error = Math.hypot(
          h.x - prev.x - ratio * (prev.x - prior.x),
          h.y - prev.y - ratio * (prev.y - prior.y),
        )
        continuing = gap(prev, prior) > 0.065 && error < 0.18 + dt * 5
      }
      const maxTravel = continuing
        ? 0.32 + dt * 16
        : 0.28 + dt * (h.score >= 0.8 ? 9 : 7.5)
      const spike =
        !restart &&
        prev &&
        (gap(h, prev) > Math.min(1.55, maxTravel) ||
          Math.abs(h.z - prev.z) > 0.34 + dt ||
          Math.abs(h.bend - prev.bend) > 0.56)
      const swapped =
        !restart &&
        prev &&
        !raw.center &&
        gap(h, prev) > 0.32 &&
        gap(h, old.hands[1 - i]) < 0.115 &&
        gap(raw.hands[1 - i], prev) < 0.115
      const rejected =
        !valid(h) ||
        ((spike || swapped) &&
          (!p || gap(h, p) > 0.32 + 7 * dt || Math.abs(h.z - p.z) > 0.23))
      this.pending[i] = valid(h) && rejected ? h : undefined
      if (rejected) {
        if (!this.badSince[i]) this.badSince[i] = t
        this.held = true
        if (prev && !restart) {
          next.hands[i] = { ...prev, score: 0 }
          for (const j of [11, 13, 15, 19])
            points[j + i] = {
              ...this.points![j + i],
              visibility: t - this.badSince[i] < 145 ? 0.46 : 0,
            }
        } else {
          next.hands[i] = { x: 0, y: 0, z: 0, bend: 0, score: 0 }
          points[15 + i].visibility = 0
          points[19 + i].visibility = 0
        }
        continue
      }
      const recovered = this.badSince[i] !== 0
      if (!restart && prev) {
        // When depth and elbow extension agree, use the current camera frame
        // for both the outbound punch and retraction. Keep the quiet filter
        // for uncorrelated depth noise and all non-boxing controls.
        const dz = h.z - prev.z,
          bend = h.bend - prev.bend
        const decisive =
          this.boxing &&
          !recovered &&
          h.score > 0.73 &&
          dz * bend > 0 &&
          Math.abs(dz) > 0.022 &&
          Math.abs(bend) > 0.036
        const lift =
          this.boxing &&
          !recovered &&
          h.score > 0.73 &&
          Math.abs(h.y - prev.y) > 0.075

        for (const key of ['x', 'y', 'z', 'bend'] as const) {
          const dead = key === 'z' ? 0.012 : key === 'bend' ? 0.018 : 0.014
          if (
            (decisive && (key === 'z' || key === 'bend')) ||
            (lift && key === 'y')
          ) {
            nextHand[key] = mix(prev[key], h[key], 0.92)
            continue
          }
          const value = follow(
            prev[key],
            h[key],
            dt,
            continuing && (key === 'x' || key === 'y') ? dead * 0.65 : dead,
          )
          nextHand[key] =
            recovered && t - this.badSince[i] < 170
              ? mix(prev[key], value, 0.78)
              : value
        }
        if (prev.poseDepth !== undefined && h.poseDepth !== undefined)
          nextHand.poseDepth = follow(prev.poseDepth, h.poseDepth, dt, 0.035)
        for (const k of [11, 13, 19]) {
          const index = k + i,
            prior = this.points![index]
          points[index].x = follow(prior.x, l[index].x, dt, next.width * 0.011)
          points[index].y = follow(prior.y, l[index].y, dt, next.width * 0.015)
        }
      }
      this.badSince[i] = 0
      points[15 + i].x = 1 - next.x - nextHand.x * next.width * 0.75
      points[15 + i].y = next.y - nextHand.y * next.width
      // Ignore the first sample after an occlusion for all actions.
      if (recovered || (old && restart)) nextHand.score = 0
    }
    this.previous = restart ? undefined : old
    this.last = t
    this.stable = next
    this.points = points
    return { body: next, points }
  }
}
