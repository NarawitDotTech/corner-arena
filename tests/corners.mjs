import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/session.ts'
import { targets } from '../src/corners.ts'
import { Quaternion } from 'three'

function fixture() {
  const s = new Session()
  let t = 100
  const frame = (x, y, hand = 1, dy = 0) => {
    t += 50
    const b = {
      x: 0.56,
      y: 0.43,
      width: 0.32,
      hands: [
        { x: 0, y: -0.7, z: 0, bend: 0.3, score: 0.92 },
        { x: 0.12, y: dy, z: 0, bend: 0.3, score: 0.93 },
      ],
      time: t,
      palmPoint: { x, y, time: t, hand },
    }
    s.sample(b, t, () => '')
  }
  return { s, frame }
}
for (const mirror of [false, true])
  test(
    'Low, offset camera and compact palm center range, horizontal reversal ' +
      mirror,
    () => {
      const { s, frame } = fixture()
      s.act('corners', 100)
      const project = (x, y) => {
        const u = x,
          v = y
        const a = 0.62 + (0.15 * u - 0.02 * v) / (1 + 0.26 * v)
        return [
          mirror ? 1 - a : a,
          0.31 + (0.19 * v) / (1 + 0.26 * v) + 0.008 * u,
        ]
      }
      for (let i = 0; i < 4; i++) {
        const pt = project(
          ...[
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ][i],
        )
        for (let j = 0; j < 100; j++) frame(...pt)
        assert.equal(s.corners.step, i + 1)
      }
      assert.equal(s.screen, 'select')
      for (const [u, v] of [
        [0.61, 0.3],
        [0.3, 0.8],
        [0.4, 0.6],
      ]) {
        for (let i = 0; i < 16; i++) frame(...project(u, v))
        assert(Math.hypot(s.pointer.x - u, s.pointer.y - v) < 0.015)
      }
      const aim = s.corners.aim(mirror ? -0.1 : 0.1, 0.1, 0.32)
      assert(aim[0] > 0 && aim[1] > 0)
      s.act('next', 60000)
      assert(!s.corners)
    },
  )
test('four five-second timers accept constant movement, low hands and tiny ranges', () => {
  const { s, frame } = fixture()
  s.act('corners', 100)
  assert.equal(targets.length, 4)
  const values = [
    [0.51, 0.5],
    [0.53, 0.5],
    [0.53, 0.52],
    [0.51, 0.52],
  ]
  for (const [i, [x, y]] of values.entries()) {
    for (let j = 0; j < 99; j++)
      frame(0.45 + j * 0.0005, 0.46 + j * 0.0005, 1, -0.91)
    assert.equal(s.corners.step, i)
    frame(x, y, 1, -0.91)
    assert.equal(s.corners.step, i + 1)
    assert.equal(s.corners.points[i].x, x)
  }
  assert.equal(s.screen, 'select')
  assert(
    s.corners.project({ x: 0.53, y: 0.52 }).distanceTo({ x: 1, y: 1 }) < 1e-6,
  )
  s.act('sport:2', 20300)
  s.act('start', 20400)
  assert(s.timedSetup)
  s.sample(
    {
      time: 25400,
      x: 0.51,
      y: 0.42,
      width: 0.3,
      hands: [{ score: 0 }, { score: 0.99, x: 0.4, y: 0.2, z: 0, bend: 0.5 }],
    },
    25400,
    () => '',
  )
  assert.equal(s.screen, 'play')
  assert(s.corners.complete)
})
test('identical positions never force a retry or invalid pointer values', () => {
  const { s, frame } = fixture()
  s.act('corners', 100)
  for (let i = 0; i < 400; i++) frame(0.42, 0.42)
  assert.equal(s.screen, 'select')
  assert.deepEqual(
    s.corners.project({ x: 0.42, y: 0.42 }).toArray(),
    [0.5, 0.5],
  )
  s.act('corners', 20200)
  s.act('cancel', 20250)
  assert.equal(s.screen, 'setup')
  assert(!s.corners)
})
test('timer saves last visible sample even when hand leaves frame, never reuses a previous corner', () => {
  const { s, frame } = fixture()
  s.act('corners', 100)
  frame(0.35, 0.2)
  s.advanceCorners(5100)
  assert.equal(s.corners.points[0].x, 0.35)
  s.advanceCorners(10100)
  assert.equal(s.corners.step, 1)
  s.sample(
    {
      hands: [{ score: 0 }, { score: 0.9 }],
      palmPoint: { x: 0.67, y: 0.25, time: 10200, hand: 1 },
    },
    10200,
    () => '',
  )
  assert.equal(s.corners.step, 2)
})
test('Physical paddle has 30 s to acquire, reaches play with face motion and no wrist depth, and freezes on loss', () => {
  const s = new Session()
  s.act('sport:2', 50)
  s.act('input:tag', 100)
  s.act('start', 150)
  s.sample(null, 200, () => '')
  s.sample(null, 26000, () => '')
  assert.equal(s.screen, 'calibrate')
  assert.equal(s.remaining, 5)
  let time = 26000
  const send = (y) => {
    time += 50
    s.sample(
      {
        x: 0.5,
        y: 0.5,
        time,
        width: 0.3,
        center: [0, y],
        hands: [{ score: 0 }, { x: 0, y, z: 0, bend: 0, score: 0.94 }],
        grip: { tracked: true, q: new Quaternion(), depth: 0.7 },
      },
      time,
      () => '',
    )
  }
  for (let i = 0; i < 30; i++) send(0.2)
  send(0.45)
  send(0.2)
  send(0.2)
  assert.equal(s.screen, 'play')
  assert.equal(s.control.grip.depth, 0.7)
  s.sample(null, time + 100, () => '')
  s.tick(0.1, time + 110)
  assert.equal(s.r.time, 0)
  send(0.45)
  send(0.45)
  send(0.45)
  assert.equal(s.r.batSpeed.length(), 0)
})
test('score storage requires explicit consent, omits identity, and next player resets controls', (t) => {
  let stored = {}
  globalThis.localStorage = {
    getItem: (k) => stored[k],
    setItem: (k, v) => (stored[k] = v),
  }
  t.after(() => delete globalThis.localStorage)
  const s = new Session()
  s.nickname = 'PRIVATE'
  s.thai = s.seated = s.red = s.tag = true
  s.b.score = 37
  s.go('result', 150)
  assert.deepEqual(stored, {})
  s.act('save', 200)
  s.act('save', 250)
  assert(!stored.corner3.includes('PRIVATE'))
  assert.equal(s.stats.length, 1)
  assert.equal(s.stats[0].score, 37)
  s.act('next', 300)
  assert.equal(s.nickname, '')
  assert(!(s.seated || s.thai || s.red || s.tag || s.saved))
  assert.equal(s.b.score, 0)
})
test('seated mode accepts a short upward motion from below the shoulders', () => {
  const { s, frame } = fixture()
  s.act('seated', 0)
  s.act('hand:1', 0)
  frame(0.4, 0.4, 1, -0.55)
  s.act('calibrate', s.last)
  for (let i = 0; i < 24; i++) frame(0.4, 0.4, 1, -0.55)
  frame(0.4, 0.4, 1, -0.425)
  frame(0.4, 0.4, 1, -0.55)
  assert.equal(s.screen, 'ready')
})
