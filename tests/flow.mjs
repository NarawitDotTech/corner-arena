import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Session } from '../src/session.ts'
import { measure, neutral } from '../src/motion.ts'
import { Bout } from '../src/boxing.ts'
import { value } from '../src/sports.ts'
function sample(time, dx = 0, dy = 0, lean = 0, z = 0) {
  const pts = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.98,
  }))
  const world = structuredClone(pts)
  for (let i = 0; i < 2; i++) {
    const s = i * 2 - 1
    pts[11 + i].x = 0.5 - 0.12 * s - lean
    pts[15 + i].x = 0.5 - 0.12 * s - 0.24 * (i ? dx : 0) - lean
    pts[15 + i].y = 0.5 - 0.32 * dy
    world[13 + i].y = 0.77
    world[15 + i].z = i ? -z : 0
  }
  return measure({ people: [pts], world: [world], time })
}
test('landmark-only setup, language, character, all matches, pause, fresh player', () => {
  let app = new Session(),
    t = 100
  const send = (ms, dx = 0, dy = 0, lean = 0, z = 0, id = '') => {
    for (let i = 0; i < ms; i += 50) {
      t += 50
      app.sample(sample(t, dx, dy, lean, z), t, () => id)
      app.tick(0.05, t)
    }
  }
  const pick = (id) => {
    for (let i = 0; i < 40; i++) {
      t += 50
      const b = sample(t)
      b.hands[0].y = -0.76
      app.sample(b, t, () => id)
      app.tick(0.05, t)
    }
    send(790)
  }
  const calibrate = () => {
    if (app.game > 0) {
      send(5050)
      return
    }
    send(1450)
    send(250, 0, 0.32)
    send(350)
  }
  pick('th')
  assert(app.thai)
  pick('en')
  pick('calibrate')
  calibrate()
  assert.equal(app.screen, 'ready')
  pick('continue')
  pick('team:1')
  pick('left')
  assert.equal(app.turn, -Math.PI / 2)
  pick('choose')
  for (let i = 0; i < 3; i++) {
    pick('sport:' + i)
    if (i === 1) pick('throwMode') // legacy forward gesture
    pick('start')
    calibrate()
    assert.equal(app.screen, 'play')
    if (i === 0) {
      send(550, 0, 0, 0, 0.37)
      send(800)
      assert.equal(app.b.tries, 1)
      send(550, 0, 0, 0.06)
      assert(app.b.x > 0.2)
      send(4100)
      assert(app.b.cpuScore + app.b.dodges + app.b.blocks > 0)
    } else if (i === 1) {
      send(2300)
      assert.equal(app.d.score, 0)
      send(300, 0.16)
      send(2300)
      assert.equal(app.d.tries, 0)
      send(100, 0, 0, 0, 0.06)
      send(800, 0, 0, 0, 0.15)
      assert.equal(app.d.tries, 1)
      send(1600)
      assert.equal(app.d.tries, 1)
      assert.equal(app.d.score, 50)
    } else {
      send(2900, 0.106)
      assert.equal(app.r.landed, 1)
      assert.equal(app.r.score + app.r.cpuScore, 0)
    }
    send(1450, 0, -0.84)
    assert.equal(app.screen, 'pause')
    pick('end')
    assert.equal(app.screen, 'result')
    if (i < 2) pick('sports')
  }
  pick('next')
  assert.equal(app.screen, 'setup')
  assert.equal(app.team, 0)
  assert(!app.motion.base)
})
test('opponent scores, blocks, and moves', () => {
  let b = new Bout(2, 2),
    c = neutral()
  let travel = 0
  for (let i = 0; i < 300; i++) {
    b.update(1 / 60, c)
    travel += Math.abs(b.bx)
  }
  assert(b.cpuScore > 0)
  assert(travel > 0)
  c.guard = 1
  for (let i = 0; i < 400; i++) b.update(1 / 60, c)
  assert(b.blocks > 0)
  b.difficulty = 0
  b.bot = undefined
  b.guardUntil = b.time + 1
  b.next = b.time + 4
  b.bxTarget = b.x = b.bx = 0
  b.z = 0.51
  b.bz = -0.44
  b.update(0.01, { ...c, strike: { hand: 0, type: 'Jab' } })
  for (let i = 0; i < 16; i++) b.update(1 / 60, c)
  assert.equal(b.message, 'Blocked')
})
test('missing tracking freezes play and pauses, ambiguous scene ignored', () => {
  let s = new Session()
  s.go('play', 80)
  s.sample(null, 100, () => null)
  s.tick(0.1, 100)
  assert.equal(s.b.time, 0)
  s.tick(0.3, 2000)
  assert.equal(s.screen, 'pause')
  assert.equal(measure({ people: [[], []], world: [], time: 0 }), null)
})
test('dart multiplier rings', () => {
  assert.equal(value(0, 0.97), 40)
  assert.equal(value(0, 0.61), 60)
})
