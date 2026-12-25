import { test } from 'node:test'
import assert from 'node:assert/strict'
import { palmCenter, shape, PalmFilter } from '../src/hand.ts'
import { Session } from '../src/session.ts'
import { neutral } from '../src/motion.ts'

function hand(closed) {
  const p = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }))
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.017
    const i = 5 + 4 * j
    p[i] = { x, y: -0.08, z: 0 }
    p[i + 1] = { x, y: -0.105, z: 0 }
    p[i + 2] = { x, y: closed ? -0.09 : -0.125, z: closed ? 0.02 : 0 }
    p[i + 3] = { x, y: closed ? -0.069 : -0.145, z: closed ? 0.015 : 0 }
  }
  return p
}
test('open to fist changes the shape without moving the palm anchor', () => {
  assert.equal(shape(hand(false)), 'open')
  assert.equal(shape(hand(true)), 'closed')
  assert.deepEqual(palmCenter(hand(false)), palmCenter(hand(true)))
})
test('default darts freezes open aim, requires reopening and cancels on loss', () => {
  const app = new Session()
  app.act('sport:1', 20)
  app.act('start', 40)
  const d = app.d
  assert(d.squeeze)
  let time = 100
  const c = neutral()
  const feed = (pose, n = 1) => {
    for (let i = 0; i < n; i++) {
      time += 50
      d.sample(
        { time, palmPoint: pose ? { time, hand: 1, shape: pose } : undefined },
        {},
        c,
        1,
        0.2,
      )
      d.update(0.05, c)
    }
  }
  feed('closed', 30)
  feed('open', 20)
  assert(!d.target)
  feed(null)
  feed('closed', 5)
  assert(!d.target)
  feed('open', 10)
  const x = d.x
  c.aim = [0.85, 0.1]
  feed('partial')
  feed('closed')
  assert.equal(d.target[0], x)
  feed('closed', 60)
  assert.equal(d.tries, 1)
  feed('open', 10)
  feed('closed', 60)
  assert.equal(d.tries, 2)
})
test('palm filter reduces stationary jitter, follows fast motion, rejects a single teleport', (t) => {
  const filter = new PalmFilter()
  let time = 0
  const sample = (x) =>
    filter.read({ x, y: 0.4, time: (time += 33), hand: 1, shape: 'open' }, 0.32)
  sample(0.4)
  let sum = 0,
    input = 0
  for (let i = 0; i < 100; i++) {
    const dx = Math.sin(i * 2) * 0.005
    sum += (sample(0.4 + dx).x - 0.4) ** 2
    input += dx ** 2
  }
  t.diagnostic(
    'Synthetic horizontal RMS at 1280 px, input ' +
      (1280 * Math.sqrt(input / 100)).toFixed(2) +
      ' filtered ' +
      (1280 * Math.sqrt(sum / 100)).toFixed(2),
  )
  assert(sum < input * 0.15)
  assert(Math.abs(sample(0.52).x - 0.52) < 0.005)
  assert(Math.abs(sample(0.64).x - 0.64) < 0.005)
  assert.equal(sample(0.13), undefined)
  assert(Math.abs(sample(0.65).x - 0.65) < 0.016)
})
