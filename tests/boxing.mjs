import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/session.ts'
import { Bout } from '../src/boxing.ts'
import { neutral } from '../src/motion.ts'

function bout(hand = -1) {
  const s = new Session()
  s.act('hand:1', 1)
  s.act('sport:0', 2)
  assert.equal(s.hand, -1)
  if (hand !== -1) s.act('hand:' + hand, 3)
  s.act('start', 4)
  let t = 10
  const push = (left = {}, right = {}, count = 1) => {
    for (let k = 0; k < count; k++) {
      const hands = [left, right].map((h, i) => ({
        x: i ? 0.35 : -0.35,
        y: -0.1,
        z: 0.09,
        bend: 0.58,
        score: 0.97,
        ...h,
      }))
      t += 40
      s.sample({ time: t, hands, x: 0.5, y: 0.5, width: 0.3 }, t, () => '')
      s.tick(0.04, t)
    }
  }
  push({}, {}, 30)
  push({ y: 0.22 }, { y: 0.22 })
  push()
  assert(s.playing)
  return { s, push }
}
const punch = { z: 0.28, bend: 0.8 },
  raised = { y: 0.22 },
  lost = { score: 0 }
test('two-hand boxing, guard independently and throw opposite punches before the first returns', () => {
  const { s, push } = bout()
  push(raised, raised, 6)
  assert.deepEqual(s.control.cover, [1, 1])
  assert.equal(s.b.tries, 0)
  push(punch, raised, 5)
  assert.equal(s.b.player.strike.hand, 0)
  assert.equal(s.control.cover[1], 1)
  push(punch, punch)
  assert.equal(s.b.player.strike.hand, 1)
  assert.equal(s.b.tries, 2)
  push(punch, punch, 5)
  push(punch, punch, 15)
  assert.equal(s.b.tries, 2)
  push({}, punch)
  push(punch, punch)
  assert.equal(s.b.tries, 3)
})
test('either visible arm remains usable without a phantom action on recovery', () => {
  for (const left of [true, false]) {
    const { s, push } = bout()
    const send = (one, other, count) =>
      left ? push(one, other, count) : push(other, one, count)
    send({}, lost, 8)
    send(punch, lost, 12)
    assert(s.playing)
    assert.equal(s.b.tries, 1)
    send({}, punch, 10)
    assert.equal(s.b.tries, 1)
    send({}, {})
    send({}, punch)
    assert.equal(s.b.tries, 2)
    send(lost, lost, 36)
    assert.equal(s.screen, 'pause')
  }
})
test('one-hand play blocks with either side, lift alone never scores as a punch', () => {
  for (const side of [0, 1]) {
    const { s, push } = bout(side)
    const send = (move, n) => (side ? push(lost, move, n) : push(move, lost, n))
    send(raised, 12)
    assert.equal(s.b.tries, 0)
    assert.equal(s.control.cover[side], 1)
    const b = new Bout(0, 0)
    b.x = b.bx = b.bxTarget = 0
    b.z = 0.5
    b.bz = -0.43
    b.bot = {
      start: 0,
      resolved: false,
      duration: 0.5,
      strike: { hand: 0, type: 'Jab' },
    }
    for (let i = 0; i < 15; i++) b.update(0.02, s.control)
    assert.equal(b.blocks, 1)
    assert.equal(b.cpuScore, 0)
    send(punch, 1)
    assert.equal(s.b.tries, 1)
  }
})
test('left guard blocks incoming punch during right cross, no protection from the striking arm', () => {
  for (const cover of [
    [1, 0],
    [0, 1],
  ]) {
    const b = new Bout(0, 0)
    b.bz = -0.38
    b.bot = {
      start: -0.22,
      resolved: false,
      duration: 0.5,
      strike: { hand: 1, type: 'Cross' },
    }
    b.update(0.01, {
      ...neutral(),
      cover,
      guard: 1,
      strike: { hand: 1, type: 'Cross' },
    })
    assert.equal(b.blocks, cover[0])
  }
})
test('gradual extension through the rearm threshold counts once per hand', () => {
  const { s, push } = bout()
  for (const z of [0.12, 0.139, 0.15, 0.163, 0.177, 0.19, 0.2, 0.21])
    push({ z }, {})
  assert.equal(s.b.tries, 1)
  push({}, {}, 10)
  for (const z of [0.12, 0.139, 0.15, 0.163, 0.177, 0.19, 0.2, 0.21])
    push({}, { z })
  assert.equal(s.b.tries, 2)
})

test('both gloves start on the input sample and score on separate overlapping timelines', (t) => {
  for (const fps of [20, 30, 60, 120]) {
    const b = new Bout(0, 0)
    const c = neutral()
    b.punch({ hand: 0, type: 'Jab' })
    assert(b.arms[0])
    assert.equal(b.tries, 1)
    b.update(1 / fps, c)
    b.punch({ hand: 1, type: 'Cross' })
    assert(b.arms[1] && b.arms[0])
    assert.equal(b.tries, 2)
    while (!b.landed && b.time < 0.3) b.update(1 / fps, c)
    t.diagnostic(
      fps +
        ' Hz, first confirmed punch to contact ' +
        Math.round(b.time * 1000) +
        ' ms of simulation time',
    )
    assert(b.time <= 0.042 + 1 / fps)
    for (let i = 0; i < fps; i++) b.update(1 / fps, c)
    assert.equal(b.landed, 2)
    assert.equal(b.best, 2)
    assert.equal(b.score, 25)
  }
})
test('blocking opens one counter bonus, then the combo expires', () => {
  const b = new Bout(0, 0)
  const c = neutral()
  c.guard = 1
  b.bot = {
    start: -0.3,
    duration: 0.6,
    strike: { hand: 1, type: 'Cross' },
    resolved: false,
  }
  b.update(0.01, c)
  assert(b.counterReady)
  b.punch({ hand: 0, type: 'Jab' })
  for (let i = 0; i < 6; i++) b.update(0.01, c)
  assert.equal(b.counterHits, 1)
  assert.equal(b.score, 22)
  assert(!b.counterReady)
  b.next = 8
  for (let i = 0; i < 150; i++) b.update(1 / 60, c)
  assert.equal(b.combo, 0)
  assert.equal(b.best, 1)
})
test('partial movement moves the glove on the first frame without scoring', () => {
  const { s, push } = bout()
  push({ z: 0.134 }, {})
  assert(s.control.extension[0] > 0.1)
  assert.equal(s.b.tries, 0)
  push({}, {}, 6)
  assert.equal(s.control.extension[0], 0)
  assert.equal(s.b.tries, 0)
})
