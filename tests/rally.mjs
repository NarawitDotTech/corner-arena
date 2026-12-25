import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V, Quaternion, Euler } from 'three'
import { Rally, shot } from '../src/rally.ts'
import { neutral } from '../src/motion.ts'
import { Session } from '../src/session.ts'

const control = neutral()
function runUntil(r, predicate, input = control) {
  for (let i = 0; i < 900 && !predicate(); i++) r.update(1 / 60, input)
  assert.ok(
    predicate(),
    JSON.stringify({
      state: r.state,
      bounce: r.bounce,
      message: r.message,
      ball: r.ball,
    }),
  )
}
function setup() {
  const r = new Rally(0, 0)
  r.state = 'flight'
  r.ball.set(0.1, 1.02, 1.25)
  r.bat.set(0.1, 1.02, 1.27)
  r.velocity.set(0, 0, 3.8)
  return r
}
function drive(v, q = new Quaternion()) {
  const r = setup()
  r.batSpeed.copy(v)
  r.rotation.copy(q)
  r.playerHit()
  return r
}

test('A serve behind either baseline bounces once on each side before contact', () => {
  for (const player of [false, true]) {
    const r = new Rally(0, 0)
    if (player) r.cpuScore = 2
    runUntil(r, () => r.state === 'flight')
    assert.equal(r.outbound, player)
    assert.equal(r.bounce, -1)
    const side = player ? 1 : -1
    assert(r.ball.z * side > 1.37)
    runUntil(r, () => r.bounce === 0)
    assert(r.ball.z * side > 0)
    runUntil(r, () => r.bounce === 1)
    assert(r.ball.z * side < 0)
    assert.equal(r.state, 'flight')
    assert.equal(r.score, 0)
  }
})
test('Easy misses are final. The next serve starts after the point break', () => {
  const r = new Rally(0, 0)
  runUntil(r, () => r.state === 'point')
  assert.equal(r.cpuScore, 1)
  assert.equal(r.landed, 0)
  assert.equal(r.velocity.length(), 0)
  const dead = r.ball.clone()
  const c = { ...control, aim: [0.42, 0] }
  for (let i = 0; i < 40; i++) r.update(1 / 60, c)
  assert(dead.equals(r.ball))
  assert.equal(r.cpuScore, 1)
  assert.equal(r.landed, 0)
  runUntil(r, () => r.state === 'serve')
  runUntil(r, () => r.state === 'flight')
  assert.equal(r.tries, 2)
  assert.equal(r.bounce, -1)
})
test('Net, wrong half, long, wide, missed by bot and double bounce all award exactly one point', () => {
  const cases = [
    [true, 0, [0, 0.9, 0.005], [0, 0, -4], false],
    [false, 0, [0, 0.9, -0.005], [0, 0, 4], true],
    [true, 0, [0, 0.787, 0.6], [0, -2, -4], false],
    [true, 0, [0, 1.2, -1.368], [0, 0, -5], false],
    [true, 0, [0.78, 0.787, -1.12], [0, -2, -4], false],
    [true, 1, [0.55, 0.96, -1.576], [0, 0, -4], true],
    [false, 1, [0.24, 0.787, 1.21], [0, -2, 4], false],
    [true, 1, [0, 0.787, -1.04], [0, -2, -4], true],
  ]
  for (const [out, bounce, p, v, player] of cases) {
    const r = setup()
    r.outbound = out
    r.bounce = bounce
    r.ball.set(...p)
    r.velocity.set(...v)
    r.step(0.004)
    assert.equal(r.state, 'point')
    r.point(!player)
    assert.deepEqual([r.score, r.cpuScore], player ? [1, 0] : [0, 1])
  }
})
test('Faster forward drives leave faster, land deeper and stay bounded', () => {
  const speeds = []
  let landing = 0
  for (const vz of [0, -0.5, -1.5, -2.5]) {
    const r = drive(new V(0, 0, vz))
    speeds.push(-r.velocity.z)
    runUntil(r, () => r.bounce === 1)
    assert(-r.ball.z > landing)
    landing = -r.ball.z
  }
  assert(speeds.every((v, i) => !i || v > speeds[i - 1]))
  assert.equal(
    shot(new V(0, 0, -12), new Quaternion(), new V(0, 0, 5)).speed,
    8.7,
  )
})
test('Control depth changes paddle plane and actual impact velocity', () => {
  const returns = []
  for (const depth of [0, 0.82]) {
    const r = setup()
    r.bounce = 1
    r.ball.set(0.1, 1.02, 1.105)
    const c = {
      ...control,
      aim: [0.1 / 0.81, 0],
      grip: { q: new Quaternion(), tracked: true, depth },
    }
    runUntil(r, () => r.landed === 1, c)
    returns.push([-r.velocity.z, r.bat.z])
  }
  assert(returns[1][0] > returns[0][0] + 1)
  assert(returns[1][1] < returns[0][1])
})
test('Brush and wrist attitude change spin, angle, flight and post-bounce response', () => {
  const top = drive(new V(0, 0.85, 0)),
    back = drive(new V(0, -0.85, 0)),
    flat = drive(new V()),
    side = drive(new V(0.85, 0, 0))
  assert(top.spin > 0.5 && back.spin < -0.5 && side.curve > 0.5)
  assert.equal(flat.spin, 0)
  const tilt = drive(
    new V(),
    new Quaternion().setFromEuler(new Euler(-0.38, 0.4, 0.32)),
  )
  assert(tilt.spin > 0 && tilt.curve > 0)
  assert(tilt.velocity.x < flat.velocity.x)
  assert.notEqual(tilt.velocity.y, flat.velocity.y)
  for (const r of [flat, side, top, back]) runUntil(r, () => r.bounce === 1)
  assert(side.ball.x > flat.ball.x)
  assert(Math.abs(top.velocity.z) > Math.abs(back.velocity.z))
  assert(back.velocity.y > 0 && top.velocity.y > 0)
})
test('The bot moves to the actual shot. Full swing coincides with legal contact', () => {
  const r = new Rally(0, 0)
  const c = { ...control, aim: [0.38, 0] }
  runUntil(r, () => r.landed === 1, c)
  const origin = r.botRoot
  let moved = 0
  for (let i = 0; i < 180 && r.tries < 2; i++) {
    r.update(1 / 60, c)
    moved = Math.max(moved, Math.abs(r.botRoot - origin))
  }
  assert(moved > 0.03)
  assert.equal(r.tries, 2)
  assert.equal(r.botSwing, 1)
  assert.equal(r.botImpact, r.time)
  assert(r.bot.distanceTo(r.ball) < 0.15)
  assert(r.velocity.z > 0)
  assert.equal(r.score + r.cpuScore, 0)
})
test('5-point booth match, 11-point deuce, and untimed practice', () => {
  const award = (r, player) => {
    r.state = 'flight'
    r.point(player)
  }
  const r = new Rally(0, 0, 5)
  for (let i = 0; i < 4; i++) {
    assert.equal(r.playerServe, i >= 2)
    award(r, true)
    assert(!r.over)
  }
  award(r, true)
  assert(r.over)
  const d = new Rally(0, 0, 11)
  d.score = d.cpuScore = 10
  const initial = d.playerServe
  award(d, false)
  assert(!d.over && d.playerServe !== initial)
  award(d, true)
  assert(!d.over && d.playerServe === initial)
  award(d, true)
  assert(!d.over)
  award(d, true)
  assert(d.over)
  assert.deepEqual([d.score, d.cpuScore], [13, 11])
  const free = new Rally(0, 0, 0)
  for (let i = 0; i < 20; i++) award(free, true)
  assert(!free.over)
})
test('Session ends on the winning point instead of the number of attempts', () => {
  const s = new Session()
  s.game = 2
  s.go('play', 100)
  s.seen = 100
  s.r.tries = 19
  s.tick(0.01, 110)
  assert.equal(s.screen, 'play')
  s.r.cpuScore = 4
  s.r.state = 'flight'
  s.r.bounce = 1
  s.r.ball.set(0.6, 0.9, 1.569)
  s.r.velocity.z = 4
  s.tick(0.01, 120)
  assert.equal(s.r.cpuScore, 5)
  assert.equal(s.screen, 'result')
})
test('A descending drive on a high ball smashes only at contact and clears the net with a legal bounce', () => {
  const q = new Quaternion().setFromEuler(new Euler(-0.22, 0.09, 0.04))
  const r = setup()
  r.bounce = 1
  r.ball.set(0.1, 1.13, 1.23)
  r.bat.y = 1.13
  r.rotation.copy(q)
  r.batSpeed.set(0.4, -0.77, -2.05)
  r.step(0.004)
  assert.equal(r.message, 'Smash')
  assert.equal(r.landed, 1)
  const speed = -r.velocity.z
  assert(speed > 8.7 && speed <= 10.8)
  assert(r.velocity.y < 0)
  assert(Math.abs(r.spin) > 0.02 && Math.abs(r.curve) > 0.02)
  runUntil(r, () => r.ball.z <= 0)
  assert(r.ball.y > 0.937)
  runUntil(r, () => r.bounce === 1)
  assert(r.ball.z < 0 && r.ball.z > -1.37 && r.velocity.y > 0)
  assert.equal(r.score + r.cpuScore, 0)
})
test('A smash needs the right speed, face angle and height, and can fail', () => {
  const q = new Quaternion().setFromEuler(new Euler(-0.36, 0, 0))
  const v = new V(0, -1.2, -2.5),
    incoming = new V(0, 0, 4)
  assert(!shot(v, q, incoming, 0.93).smash)
  assert(!shot(new V(0, -0.12, -2.5), q, incoming, 1.12).smash)
  assert(!shot(v, new Quaternion(), incoming, 1.12).smash)
  assert(!shot(new V(0, -1, 0.5), q, incoming, 1.12).smash)
  assert.equal(shot(new V(0, -4, -4), q, incoming, 1.2).speed, 10.8)
  const r = setup()
  r.bat.y = r.ball.y = 1.04
  r.rotation.copy(q)
  r.batSpeed.copy(v)
  r.bounce = 1
  r.step(0.004)
  assert.equal(r.message, 'Smash')
  runUntil(r, () => r.state === 'point')
  assert.equal(r.cpuScore, 1)
  assert(Math.abs(r.ball.z) < 0.05)
})
