import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion } from 'three'
import { Darts } from '../src/darts.ts'
import { neutral } from '../src/motion.ts'

function trial(angle = 0, flat = false) {
  const d = new Darts(flat),
    c = neutral()
  let time = 0
  const push = (z, frames = 1, dx = 0, y = 0) => {
    for (let i = 0; i < frames; i++) {
      const h = { x: dx, y, z }
      const q = new Quaternion().setFromEuler(new Euler(angle, -angle, angle))
      d.sample(
        { hands: [h, h], time: (time += 50), grip: { tracked: true, q } },
        {
          hands: [
            { y: 0, z: 0 },
            { y: 0, z: 0 },
          ],
        },
        c,
        1,
        0.24,
      )
      d.update(0.05, c)
    }
  }
  push(0, 100)
  return { push, d }
}
test('stationary, minor noise, a single depth spike, lost tracking and hover produce no darts', () => {
  const { push, d } = trial()
  for (let i = 0; i < 80; i++) push(0.008 * Math.sin(i))
  push(0.19)
  push(0, 15)
  push(0.068)
  d.cancel()
  push(0, 80)
  assert.equal(d.tries, 0)
  assert(!d.target)
})
test('forward motion alone releases one dart before any retraction. Pitch, yaw, roll and hand speed affect flight', () => {
  const run = (angle, speed) => {
    const { push, d } = trial(angle)
    push(speed)
    push(0.093)
    assert.equal(d.tries, 0)
    assert(d.target)
    const target = d.target
    push(0.125, 70)
    assert.equal(d.tries, 1)
    push(0, 150)
    assert.equal(d.tries, 1)
    return { target, duration: d.duration }
  }
  const flat = run(0, 0.04),
    tilt = run(0.4, 0.04),
    fast = run(0, 0.076)
  assert(tilt.target[0] > flat.target[0] && tilt.target[1] > flat.target[1])
  assert(fast.duration < flat.duration)
})

test('backward-only movement, then resting behind the aim plane, produces no throw', () => {
  const { push, d } = trial()
  for (let i = 1; i <= 18; i++) push(-i * 0.01)
  push(-0.18, 60)
  assert.equal(d.tries, 0)
  assert(!d.target)
})
test('optional backswing followed by one gentle forward extension releases before return', () => {
  const { push, d } = trial()
  push(-0.06, 8)
  push(-0.03)
  push(0)
  push(0.029)
  push(0.061)
  push(0.084)
  assert(d.target)
  push(0.084, 75)
  assert.equal(d.tries, 1)
  push(0, 30)
  push(0.042)
  push(0.092)
  push(0.12, 60)
  assert.equal(d.tries, 2)
})
test('2D seated mode uses a brief upward stroke with depth held constant', () => {
  const { push, d } = trial(0, true)
  push(0, 7, 0, -0.07)
  assert(!d.target)
  push(0, 1, 0, 0.07)
  push(0, 1, 0, 0.16)
  push(0, 1, 0, 0.2)
  assert(d.target)
  push(0, 65, 0, 0.2)
  assert.equal(d.tries, 1)
})
test('a single depth step to a stationary hold or tiny reversal never completes a release', () => {
  for (const end of [0.092, 0.0919]) {
    const { push, d } = trial()
    push(0.092)
    push(end, 40)
    assert.equal(d.tries, 0)
    assert(!d.target)
  }
})
